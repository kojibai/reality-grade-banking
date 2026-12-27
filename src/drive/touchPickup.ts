import type {Entry} from "./model";

// Let a swipe scroll normally. Only a stationary press picks up the item.
// Use the same folder and parent targets as a native desktop drop.
export function touchPickup(
  source: HTMLElement, touch: Pick<Touch,"clientX" | "clientY" | "identifier">, item: Entry,
  drop: (parent: string) => void, finish: () => void,
) {
  const scope = source.closest<HTMLElement>(".dv")!;
  let x = touch.clientX, y = touch.clientY;
  let ghost: HTMLDivElement | undefined;
  let target: HTMLElement | undefined;
  let frame = 0;
  const timer = window.setTimeout(() => {
    if (!source.isConnected) return cancel();
    ghost = document.createElement("div");
    ghost.className = "dv-lift";
    ghost.textContent = item.alias ?? item.name;
    ghost.setAttribute("aria-hidden","true");
    source.dataset.lifted = "true";
    scope.append(ghost);
    track();
  }, 300);
  function position() {
    const el = document.elementFromPoint(x,y);
    const zone = el?.closest<HTMLElement>("[data-folder-target]");
    const parent = zone?.dataset.folderTarget;
    const next = zone && scope.contains(zone) && parent !== item.id && parent !== item.parent ? zone : undefined;
    if (next !== target) {
      if (target) delete target.dataset.touchDrop;
      target = next;
      if (target) target.dataset.touchDrop = "true";
    }
    return el;
  }
  function track() {
    if (!ghost || !source.isConnected) return cancel();
    const el = position();
    ghost.style.transform = "translate3d("+Math.max(8, Math.min(x-90,innerWidth-194))+"px,"+Math.max(6,y-70)+"px,0)";
    const speed = (v:number, low:number, high:number) => v < low+48 ? -9 : v > high-48 ? 9 : 0;
    const strip = el?.closest<HTMLElement>(".dv-strip");
    if (strip) {
      const rect=strip.getBoundingClientRect();
      strip.scrollLeft+=speed(x,rect.left,rect.right);
    }
    let scroller:HTMLElement|null=source.parentElement;
    while(scroller && !(scroller.scrollHeight>scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY)))
      scroller=scroller.parentElement;
    const rect=scroller?.getBoundingClientRect();
    const dy=speed(y, Math.max(0,rect?.top??0), Math.min(innerHeight,rect?.bottom??innerHeight));
    if(dy) (scroller??window).scrollBy(0,dy);
    frame=requestAnimationFrame(track);
  }
  function move(e:TouchEvent) {
    const finger=e.touches[0];
    if(e.touches.length!==1 || finger.identifier!==touch.identifier)return cancel();
    x=finger.clientX;
    y=finger.clientY;
    if (!ghost) {
      if (Math.hypot(x-touch.clientX,y-touch.clientY)>9) cancel();
      return;
    }
    if(!e.cancelable)return cancel();
    e.preventDefault();
    position();
  }
  function end(e:TouchEvent) {
    if(!ghost || e.touches.length || !source.isConnected)return cancel();
    if(e.cancelable)e.preventDefault();
    const finger=e.changedTouches[0];
    if (!finger || finger.identifier!==touch.identifier)return cancel();
    x=finger.clientX;y=finger.clientY;
    position();
    const parent=target?.dataset.folderTarget;
    cancel();
    if(parent!==undefined)drop(parent);
  }
  function cancel(){
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    ghost?.remove();
    delete source.dataset.lifted;
    if(target)delete target.dataset.touchDrop;
    scope.removeEventListener("touchmove",move);
    scope.removeEventListener("touchend",end);
    scope.removeEventListener("touchcancel",cancel);
    document.removeEventListener("touchstart",cancel,true);
    document.removeEventListener("visibilitychange",cancel);
    window.removeEventListener("blur",cancel);
    finish();
  }
  scope.addEventListener("touchmove",move,{passive:false});
  scope.addEventListener("touchend",end,{passive:false});
  scope.addEventListener("touchcancel",cancel);
  document.addEventListener("touchstart",cancel,true);
  document.addEventListener("visibilitychange",cancel);
  window.addEventListener("blur",cancel);
  return cancel;
}
