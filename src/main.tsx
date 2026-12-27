import {mountBank} from './mountBank';

// The Android launcher fetches the same static Bank entry at a separate URL.
if (location.pathname === '/app/android-launch') {
  history.replaceState(history.state, '', '/' + location.search + location.hash);
}

mountBank();
