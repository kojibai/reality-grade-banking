// Safari can reject history writes during a burst of taps. Never call
// history.back() for a sheet that did not get its own history entry.
export function pushRouteEntry(state:unknown,hash:string,stack:Pick<History,'pushState'>=history) {
  try {
    stack.pushState(state,'',hash);
    return true;
  } catch(error) {
    if(!(error instanceof DOMException && error.name==='SecurityError'))throw error;
    return false;
  }
}
