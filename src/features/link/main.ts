import { navigate, useView } from "../../state";
import { cancelReplay } from "../../ui/guidePlayer/guideStepEngine";
import type { Bike, BikeView } from "../../v4/integration/Bike";
import { RearLink, type RearEvent } from "./index";
import { hasRear } from "./model";
import { configId, forStep, rearId, resolveRear, unavailable } from "./rear";
import labels from "./rear-six-r4-presentation.json";
import { bindHistory } from "./history";

export type Mode = 0 | 1 | 2 | 3 | 4 | 5;
type Panel = Exclude<Mode, 4> | "pilot";
type Surface = "bike" | "find" | "overview" | "focus" | Panel;
type Place = { view: BikeView; backwards: boolean; resumeCamera: Bike["frame"]["resumeCamera"] };
const overview = labels.returnMessages.withoutOriginatingStep;
const [single, other, missing, expired] = labels.returnMessages.fallbacks;
export interface Scene {
  surface: Surface;
  returnLabel?:string;
  aid: boolean;
  initial?: BikeView;
  event?: RearEvent;
  overview?: typeof overview;
  message?: string;
}
const selection = () => useView.getState().slotSelection;
function mismatch() {
  const s = selection();
  if (s["slot.drivetrain_rear"] === "single_speed_kit") return single;
  if (configId(s) !== labels.configId) return other;
}

// One controller per shell. "find" and "overview" stay over the live bike.
// The host owns rendering and disposes the outgoing scene before mounting another.
export class MainLink {
  private readonly rear = new RearLink(() => {}); // consume synchronous results here
  private place?: Place;
  private origin?: Panel;
  private changed = false;
  private desk?:{scene:Scene;state:ReturnType<typeof useView.getState>};
  private restore?: Place;
  private sync?: () => void;
  private scene: Scene = { surface: "bike", aid: false };
  constructor(private readonly emit: (scene: Scene) => void) {}
  get current(): Readonly<Scene> { return this.scene; }
  get active() { return this.scene.aid || this.scene.surface !== "bike"; }

  private show(scene: Scene) {
    this.scene = scene;
    this.sync?.();
    this.emit(scene);
  }
  private panel(surface: Panel, message?: string) {
    cancelReplay();
    navigate(typeof surface === "number" ? surface : 1);
    useView.setState({ spin:false, pressure:0, spread:0, detail:"", l2Params:{},
      selected:"frame_main", workTarget:false, guideStep:0, resumeGuide:false });
    this.show({ surface, aid:false, message });
  }
  private remember(bike?: Bike) {
    this.restore = undefined;
    if (!bike?.frame || !bike.body || bike.error ||
        configId(bike.body.selection) !== configId(selection())) return;
    this.place = { view:bike.snapshot(), backwards:bike.backwards, resumeCamera:bike.frame.resumeCamera };
  }
  private catalog(reason: typeof missing) {
    this.rear.clear();
    this.origin = undefined;
    this.panel(1, reason.userMessageZh);
  }

  /** 4 is an interrupt. Ordinary modes replace each other without adding an exit. */
  open(target: Mode | "find" | "overview", bike?: Bike) {
    const {surface,aid} = this.scene;
    if (aid || surface === target) return;
    if (target === 4) {
      cancelReplay();
      bike?.stop();
      return this.show({ ...this.scene, aid:true });
    }
    if (surface === "focus") return unavailable("请先返回原步骤或调校台。");
    const live = surface === "bike" || surface === "overview" || surface === "find";
    if (target === "find" || target === "overview") {
      if (!live || !bike?.frame) return unavailable("请先回到整车。");
      if (target === "find") return this.show({ surface:target, aid:false });
      const reason = mismatch();
      if (!reason && bike.selected !== rearId) return unavailable("请先在整车中点选后拨。");
      if (reason || !hasRear(bike) || !resolveRear(selection(),forStep(1)).ok) {
        this.remember(bike);
        return this.catalog(reason ?? missing);
      }
      return this.show({ surface:target, aid:false, overview });
    }
    if (live) this.remember(bike);
    this.panel(target);
  }

  /** A part without a source step never starts a guide on its own. */
  start(bike: Bike, step: number, anchorId = rearId) {
    if (this.scene.aid || this.scene.surface !== "overview") return;
    if (bike.selected !== rearId) return unavailable("已更换选中件，请重新选择。");
    this.remember(bike);
    const result = this.rear.toStep(bike, step, anchorId);
    if (!result.ok) return this.catalog(mismatch() ?? missing);
    // The outer return owns the full BikeView, including front pose and pressure.
    this.rear.clear();
    this.show({ surface:"pilot", aid:false, event:result.event });
  }

  focusPart(id:string,label:string){
    const {surface,aid}=this.scene;
    if(aid||typeof surface!=="number"||!id)return;
    cancelReplay();
    this.desk={scene:this.scene,state:useView.getState()};
    navigate(0);
    useView.setState({selected:id,highlight:[id],cameraId:id,spin:false});
    this.show({surface:"focus",aid:false,returnLabel:label,
      initial:{selected:id,progress:0,level:"local",camera:"auto",facing:"auto"}});
  }

  locate(source: "guide" | "tuning", step: number | null) {
    const {surface,aid} = this.scene;
    if (aid || surface === "bike" || surface === "overview" || surface === "find" || surface === "focus") return;
    const reason = mismatch();
    if (reason) return this.catalog(reason);
    const state = useView.getState();
    if (step !== null && step !== state.guideStep) return unavailable("步骤已变化，请从当前步骤重新定位。");
    const result = this.rear.toBike(source, step);
    if (!result.ok) return this.catalog(missing);
    const event = result.event;
    this.origin = surface;
    this.show({ surface:"focus", aid:false, event, initial:{ selected:rearId, level:"part",
      teeth:event.tuning?.teeth, progress:event.link?.returnTo.progress ?? 0, camera:"auto", facing:"auto" } });
  }

  /** Pass the exact Scene used for this mount. Late loads cannot claim a newer visit. */
  ready(mount: Scene, bike: Bike) {
    if (mount !== this.scene || (!bike.frame && !bike.error)) return;
    if (mount.surface === "focus" && mount.event) {
      const problem = this.rear.ready(mount.event.id,bike);
      if (problem) this.catalog(mismatch() ?? missing);
    } else if (mount.surface === "bike" && this.restore) {
      const {view,backwards,resumeCamera} = this.restore;
      this.restore = undefined;
      if (bike.error || !bike.body || configId(bike.body.selection) !== configId(selection()) ||
          (view.selected && !bike.parts.some(p => p.partId === view.selected))) {
        return this.show({ surface:"bike", aid:false, message:"原选中件无法恢复，请在当前整车重新选择。" });
      }
      bike.backwards = backwards;
      bike.frame.resumeCamera = resumeCamera;
    }
  }

  back() {
    if (!this.active) return;
    const {surface,aid} = this.scene;
    if (aid) return this.show({ ...this.scene, aid:false });
    if(surface==="focus"&&this.desk){
      const {scene,state}=this.desk;
      this.desk=undefined;
      useView.setState({...state,resumeGuide:!!state.guide,spin:false});
      this.show(scene);
      return;
    }
    if (surface === "focus") {
      const from = this.origin;
      this.origin = undefined;
      const result = this.rear.back();
      if (from === undefined || !result.ok || result.event.message) return this.catalog(mismatch() ?? expired);
      const event = result.event;
      useView.setState({ resumeGuide:from !== "pilot" && !!event.resumeStep, spin:false });
      return this.show({ surface:from, aid:false, event });
    }
    if (surface === "find" || surface === "overview") return this.show({ surface:"bike", aid:false });
    cancelReplay();
    this.restore = this.place;
    this.place = undefined;
    navigate(0);
    useView.setState({ selected:"", workTarget:false, detail:"", l2Params:{}, spin:false, pressure:0, spread:0 });
    const message = this.changed ? "已保留新配置，原选中件、视角和旧调校现场已失效。" : undefined;
    this.changed = false;
    this.show({ surface:"bike", aid:false, initial:this.restore?.view, message });
  }
  ride() {
    // A test ride always starts assembled, with the brake levers released.
    this.place = undefined;
    this.back();
  }
  close() { this.back(); }

  /** Install once, replacing RearLink.bindBack. A slot change invalidates even
   * an A -> B -> A trip. Do not navigate away from an ordinary slot editor. */
  bind(win: Window) {
    if (this.sync) throw Error("Already bound");
    const history = bindHistory(win, () => this.active, () => this.back());
    this.sync = history.sync;
    const unsubscribe = useView.subscribe((s,old) => {
      if (configId(s.slotSelection) === configId(old.slotSelection)) return;
      const {surface,aid} = this.scene;
      const stale = surface === "focus" || surface === "overview" || surface === "pilot";
      if (!stale && !this.place && !this.restore) return;
      this.place = this.restore = undefined;this.desk=undefined;
      this.changed = surface !== "bike";
      if (stale) {
        this.catalog(mismatch() ?? expired);
        if (aid) this.open(4);
      } else {
        this.show({ surface, aid, message:"已保留新配置，旧现场已失效。" });
      }
    });
    return () => {
      unsubscribe();
      history.dispose();
      this.sync = undefined;
      this.rear.clear();
    };
  }
}
