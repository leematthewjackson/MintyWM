"use strict";
// Node simulation of the Cinnamon integration. Real Cinnamon/X11 testing is also required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { MintyLayout: ML } = require("./mintyLayoutCore.js");
const schema = require("./settings-schema.json");
let signalId = 0, timerId = 0;
const timers = new Map(), hotkeys = new Map(), errors = [], warnings = [];
class Signals {
    constructor() { this.signals = new Map(); }
    connect(signal, callback) { const id = ++signalId; this.signals.set(id, {signal, callback}); return id; }
    disconnect(id) { this.signals.delete(id); }
    emit(signal, ...args) {
        for (const v of [...this.signals.values()]) if (v.signal === signal) v.callback(this, ...args);
    }
}
class Actor extends Signals {
    constructor(opts = {}) { super(); this.children = []; this.visible = true; this.width = 650; this.height = 400; this.x = 0; this.y = 0; this.text = opts.text || ""; }
    set_size(w,h) { this.width=w; this.height=h; }
    set_position(x,y) { this.x=x; this.y=y; }
    set_style(style) { this.style=style; }
    set_style_class_name() {}
    set_text(s) { this.text=s; }
    add_child(child) { this.children.push(child); }
    add_actor(child) { this.add_child(child); }
    set_width(w) { this.width=w; }
    queue_relayout() {}
    get_clutter_text() { return {set_line_wrap(){},set_ellipsize(){},set_line_wrap_mode(){}}; }
    get_preferred_height(w) {
        // A simple recursive estimate for the test; not a real Clutter renderer.
        return [0, this.children.length ? 30+this.children.reduce((n,c)=>n+c.get_preferred_height(w)[1],0) : 25];
    }
    destroy_all_children() { for (const child of this.children) child.destroy(); this.children=[]; }
    grab_key_focus() {}
    hide() { this.visible=false; this.hideCount=(this.hideCount||0)+1; }
    show() { this.visible=true; }
    destroy() { this.destroy_all_children(); this.visible=false; this.signals.clear(); }
}
const areas = [{x:0,y:30,width:1200,height:770}, {x:1200,y:30,width:1200,height:770}];
const ws = [0, 1].map(n => ({index:()=>n, get_work_area_for_monitor:i=>areas[i]}));
const wm = new Signals(), display = new Signals(), stage = new Signals(), workspaceManager = new Signals(), uiGroup = new Actor();
let current = ws[0], modal = null;
workspaceManager.get_active_workspace = () => current;
workspaceManager.get_n_workspaces = () => ws.length;
display.get_current_monitor = () => 0;
display.get_monitor_geometry = i => areas[i];
display.focus_window = null;
const windows = [];
class Win extends Signals {
    constructor(name, mon=0, space=ws[0]) {
        super(); this.name=name; this.mon=mon; this.space=space; this.window_type=1;
        this.minimized=false; this.resizeable=true; this.maximized=0; this.fullscreen=false; this.above=false;
        this.actor=new Actor(); this.actor.meta_window=this;
        this.move_resize_frame(true, areas[mon].x+100, 100, 480, 350);
    }
    get_frame_rect() { return {...this.frame}; }
    get_buffer_rect() { return this.get_frame_rect(); }
    get_monitor() { return this.mon; }
    get_workspace() { return this.space; }
    located_on_workspace(w) { return w===this.space; }
    allows_move() { return true; }
    is_override_redirect() { return false; }
    is_skip_taskbar() { return false; }
    is_on_all_workspaces() { return false; }
    is_fullscreen() { return this.fullscreen; }
    get_maximized() { return this.maximized; }
    unmaximize() { this.maximized=0; }
    get_transient_for() { return null; }
    get_compositor_private() { return this.ready===false?null:this.actor; }
    get_wm_class() { return this.name; }
    get_wm_class_instance() { return this.name; }
    get_title() { return "Private window title"; }
    get_tile_type() { return 0; }
    is_above() { return this.above; }
    make_above() { this.above=true; }
    unmake_above() { this.above=false; }
    move_resize_frame(_u,x,y,width,height) { this.frame={x,y,width,height}; this.actor.set_position(x,y); this.actor.set_size(width,height); }
    move_frame(_u,x,y) { this.move_resize_frame(true,x,y,this.frame.width,this.frame.height); }
    activate() { display.focus_window=this; display.emit("notify::focus-window"); }
}
const settings = {}, callbacks = new Map();
let failSettings = false;
const bindingSettings = {
    "org.cinnamon.desktop.keybindings": {"custom-list":["custom0"]},
    "org.cinnamon.desktop.keybindings.wm": {"close":["<Super>w"], "native-test":["<Primary><Super>Up"]},
    "org.cinnamon.desktop.keybindings.media-keys": {},
};
const settingsSources = {
    lookup(id) { return id in bindingSettings ? {list_keys:()=>Object.keys(bindingSettings[id])} :
        id.endsWith(".custom-keybinding") ? {} : null; }
};
const gio = {File:{new_for_path:path=>({load_contents:()=>[true,fs.readFileSync(path),null]})},SettingsSchemaSource:{get_default:()=>settingsSources},Settings:{
    new(id){return {get_value:k=>({get_type_string:()=>Array.isArray(bindingSettings[id][k])?"as":"s"}),get_strv:k=>bindingSettings[id][k]};},
    new_with_path(){return {get_strv:()=>["<Super>e"]};}
}};
const manager = {
    bindings:new Map(),
    addHotKey(id,binding,fn) { hotkeys.set(id,{binding,fn}); return true; },
    removeHotKey(id) { hotkeys.delete(id); }
};
const Main = {
    keybindingManager:manager, layoutManager:Object.assign(new Signals(),{monitors:areas,primaryMonitor:areas[0]}), uiGroup,
    pushModal(actor){modal=actor;return true;}, popModal(actor){assert.equal(modal,actor);modal=null;}
};
const context = {
    imports:{ui:{main:Main,settings:{BindingDirection:{IN:0},ExtensionSettings: class {
        constructor(target) { if (failSettings) throw new Error("simulated settings unavailable"); this.target=target; }
        bindProperty(_dir,key,property,fn){assert.ok(schema[key],key); this.target[property]=Object.hasOwn(settings,key)?settings[key]:JSON.parse(JSON.stringify(schema[key].default)); callbacks.set(key,fn);}
        setValue(key,value){settings[key]=value; this.target[key]=value;}
        finalize(){callbacks.clear();}
    }}},gi:{Gio:gio,Meta:{WindowType:{NORMAL:1},MaximizeFlags:{BOTH:3},is_wayland_compositor:()=>false},St:{Widget:Actor,BoxLayout:Actor,Label:Actor,ScrollView:Actor,PolicyType:{NEVER:0,AUTOMATIC:1}},Pango:{EllipsizeMode:{NONE:0},WrapMode:{WORD_CHAR:0}},
        Clutter:{BinLayout:class {},ActorAlign:{CENTER:0},EVENT_STOP:1,EVENT_PROPAGATE:0,KEY_Escape:27,EventType:{KEY_PRESS:1}}},
        mainloop:{timeout_add(_delay,fn){const id=++timerId;timers.set(id,fn);return id;},source_remove(id){timers.delete(id);}},
        byteArray:{toString:bytes=>bytes.toString("utf8")},searchPath:[],mintyLayoutCore:{MintyLayout:ML}},
    extensionPath:__dirname,
    global:{display,window_manager:wm,workspace_manager:workspaceManager,stage,ui_scale:1,
        get_window_actors:()=>windows.map(w=>w.actor),get_current_time:()=>1,
        logError:error=>errors.push(String(error)),logWarning:message=>warnings.push(message),log:()=>{}},
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(require.resolve("./extension.js"),"utf8"),context);
const run = code => vm.runInContext(code,context);
const state = () => context.global.mintywm.state();
function flush(){let guard=0;while(timers.size){assert.ok(guard++<150,"timers terminate"); const [id,fn]=timers.entries().next().value;timers.delete(id);fn();}}
function press(id){assert.ok(hotkeys.has("mintywm-"+id),id);hotkeys.get("mintywm-"+id).fn();flush();}
function open(name,mon=0,space=ws[0]){const w=new Win(name,mon,space);windows.push(w);display.emit("window-created",w);flush();return w;}
// An incomplete installation must fail safely instead of tiling without keys.
run('init({path:extensionPath + "/missing"}); enable();');
assert.equal(hotkeys.size,0);
assert.equal(context.global.mintywm,undefined);
assert.ok(errors.some(error=>error.includes("shortcut defaults")));
errors.length=0;
run('init({path:extensionPath});');
const schemaKeys = Object.keys(schema).filter(key => schema[key].type === "keybinding").sort();
assert.deepEqual(Array.from(run("KEY_IDS")).sort(),schemaKeys,"schema and popup list the same shortcut IDs");
for (const key of schemaKeys) assert.equal(run("CONFIG[" + JSON.stringify(key) + "]"),schema[key].default,"fallback matches schema: " + key);
// A missing Cinnamon settings service must not silently remove tiling controls.
failSettings = true;
run("enable()");flush();
assert.ok(hotkeys.has("mintywm-keyCheatSheet"));
assert.equal(hotkeys.get("mintywm-keyToggleSplit").binding,schema.keyToggleSplit.default);
assert.ok(errors.some(error=>error.includes("simulated settings unavailable")));
run("disable()");assert.equal(hotkeys.size,0);assert.equal(timers.size,0);
failSettings = false;
errors.length = 0;
// A saved custom key must override the schema; a deliberately empty key remains empty.
settings.keyToggleSplit = "<Super><Alt>j";
settings.keyFocusDown = "";
run("enable()");flush();
assert.equal(hotkeys.get("mintywm-keyToggleSplit").binding,"<Super><Alt>j");
assert.ok(!hotkeys.has("mintywm-keyFocusDown"));
run("disable()");
failSettings = true;
run("enable()");flush();
assert.equal(hotkeys.get("mintywm-keyToggleSplit").binding,"<Super><Alt>j","retain loaded custom key if settings subsequently fail");
assert.ok(!hotkeys.has("mintywm-keyFocusDown"),"retain intentionally disabled key if settings subsequently fail");
run("disable()");
failSettings = false;
errors.length = 0;
delete settings.keyToggleSplit;
delete settings.keyFocusDown;
run("enable()");flush();
assert.equal(hotkeys.size,14,"existing native focus-up conflict remains untouched");
assert.ok(warnings.some(x=>x.includes("keyFocusUp")));
assert.ok(!hotkeys.has("mintywm-keyClose"));
const a=open("AppA"), b=open("AppB");
assert.equal(state().tiled,2);
assert.ok(a.frame.x+a.frame.width<=b.frame.x || b.frame.x+b.frame.width<=a.frame.x);
a.activate();press("keyFocusRight");assert.equal(display.focus_window,b);
// Directional swap is an actual leaf exchange. The original binding remains intact.
assert.equal(hotkeys.get("mintywm-keySwapLeft").binding,"<Super><Control><Shift>Left");
const oldA = {...a.frame}, oldB={...b.frame};
a.activate();press("keySwapRight");assert.deepEqual(a.frame,oldB);assert.deepEqual(b.frame,oldA);
press("keySwapLeft");assert.deepEqual(a.frame,oldA);assert.deepEqual(b.frame,oldB);
assert.equal(hotkeys.get("mintywm-keyToggleSplit").binding,"<Super>j");
const splitBefore = run('app._trees["1:0"].horizontal');
press("keyToggleSplit");assert.notEqual(run('app._trees["1:0"].horizontal'),splitBefore);
press("keyToggleSplit");assert.equal(run('app._trees["1:0"].horizontal'),splitBefore);
const c=open("AppC",1);b.activate();press("keyFocusRight");assert.equal(display.focus_window,c);
a.activate();press("keyToggleFloat");assert.equal(state().floating,1);assert.equal(state().tiled,2);assert.equal(a.above,true);
press("keyAlwaysFloat");assert.equal(state().alwaysFloating,true);
press("keyAlwaysFloat");assert.equal(state().floating,0,"removing rule retiles the focused window");
press("keyToggleWorkspace");assert.equal(state().on,false);assert.equal(state().tiled,0);
press("keyToggleWorkspace");assert.equal(state().on,true);
press("keyToggleTiling");assert.equal(state().globalOn,false);
press("keyToggleTiling");assert.equal(state().globalOn,true);
a.maximized=3; a.move_resize_frame(true,0,30,1200,770);
press("keyRetile");
assert.equal(a.maximized,0,"original tiling releases a maximised window");
assert.equal(state().tiled,3);
assert.ok(a.frame.width<1200,"maximised window no longer overlaps other tiles");
a.space=ws[1];a.emit("workspace-changed");flush();assert.equal(state().tiled,2);
current=ws[1];wm.emit("switch-workspace");flush();assert.equal(state().tiled,1);
a.activate();
ML.KEY_LABELS = []; // emulate an outdated geometry helper's labels
press("keyCheatSheet"); delete ML.KEY_LABELS; assert.ok(modal);assert.match(run("app._cheatStatus.text"),/Workspace 2/);
assert.match(run("app._cheat.children[0].style"),/border: 2px solid rgb\(0,255,204\)/,"original mint border");
assert.equal(run("app._cheatKeys.children.length"),2,"two full-sized columns");
assert.ok(run('app._cheatScroll.height') <= areas[0].height-48,"card capped within monitor");
const rendered = run(`(function all(actor) { return [actor.text, ...actor.children.flatMap(all)]; })(app._cheatKeys)`);
assert.ok(rendered.includes("Change split direction"),"Super+J is displayed");
assert.ok(rendered.includes("Super+J"),"Super+J is visible");
assert.ok(rendered.includes("Swap left") && rendered.includes("Swap right"),"swap shortcuts shown");
assert.ok(rendered.includes("Re-tile workspace"),"manual recovery shown");
press("keyToggleTiling");assert.match(run("app._cheatStatus.text"),/Paused everywhere/);
stage.emit("captured-event",{type:()=>1,get_key_symbol:()=>27});assert.equal(modal,null);
press("keyToggleTiling");
const ownedBorders = run("Array.from(app._borders.values(), border => border.box)");
run("disable()");assert.equal(hotkeys.size,0);assert.equal(timers.size,0);assert.equal(display.signals.size,0);assert.equal(stage.signals.size,0);
assert.ok(ownedBorders.every(actor=>!actor.visible),"owned border actors are destroyed");
assert.equal(wm.signals.size,0);
assert.equal(workspaceManager.signals.size,0);
assert.equal(Main.layoutManager.signals.size,0);
assert.equal(callbacks.size,0);
assert.ok(windows.every(w=>w.signals.size===0 && !w.above));
assert.equal(context.global.mintywm,undefined);
// Simulate shell restart with a late-restored full-size window. The follow-up
// must correct it even if the initial layout was overwritten after enable().
current=ws[0]; b.maximized=3;
run("enable()");
b.maximized=3; b.move_resize_frame(true,0,30,1200,770);
flush();
assert.equal(b.maximized,0);
assert.equal(state().tiled,2);
assert.ok(b.frame.x>=0 && b.frame.x+b.frame.width<=1200);
// A terminal appearing at its old position on the first map must be hidden
// and repositioned even if its initial actor was not available at window-created.
const late=new Win("Terminal");
late.ready=false;windows.push(late);display.emit("window-created",late);flush();
late.move_resize_frame(true,0,30,900,650);late.ready=true;
wm.emit("map",late.actor);flush();
assert.ok(late.actor.hideCount>0 && late.actor.visible,"first map is concealed then revealed");
assert.equal(state().tiled,3);
assert.notDeepEqual(late.frame,{x:0,y:30,width:900,height:650},"late old geometry corrected");
run("disable()");
assert.equal(timers.size,0);
assert.deepEqual(errors,[]);
console.log("extension integration simulation: ok");
