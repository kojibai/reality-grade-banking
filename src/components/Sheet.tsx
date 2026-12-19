import { feedback } from '../core/interaction-feedback';
import { useLayoutEffect, useId, useRef, type ReactNode } from 'react';
import { restorePanelFocus } from '../core/return-focus';
import { ArrowLeft, X } from 'lucide-react';
import { lockDocumentScroll } from '../core/scroll-lock';
import './sheet-navigation.css';

export function Sheet({ title, children, onClose, active = true, navigation = 'close', className = '', presentation = 'modal' }: { title: string; children: ReactNode; onClose: () => void; active?: boolean; navigation?: 'close'|'back'; className?: string; presentation?: 'modal'|'embedded' }) {
  const ref = useRef<HTMLDialogElement>(null), returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId(), pointerReturn = useRef(false);
  useLayoutEffect(() => {
    if (!active || presentation === 'embedded') return;
    const dialog = ref.current;
    if (!returnFocus.current?.isConnected) { returnFocus.current = document.activeElement as HTMLElement | null; pointerReturn.current = !returnFocus.current?.matches(':focus-visible'); }
    // React restores nested layout effects child first. Keep an already-open
    // child above its parent when both retained panels return from a public page.
    const children=[...dialog?.querySelectorAll<HTMLDialogElement>('dialog[open]')??[]];
    const focus=document.activeElement as HTMLElement|null;
    dialog?.showModal();
    for(const child of children){child.close();child.showModal();}
    if(children.some(child=>focus&&child.contains(focus)))focus?.focus({preventScroll:true});
    const unlock = lockDocumentScroll();
    return () => {
      dialog?.close(); unlock();
      // Keep the original opener through public-page suspension. Restore after
      // React removes the closing dialog, without focusing a hidden bank.
      queueMicrotask(() => { const focus = returnFocus.current; if (!dialog?.open && focus?.isConnected && !focus.closest('[hidden],[inert]')) restorePanelFocus(focus, pointerReturn.current); });
    };
  }, [active, presentation]);
  const dismiss = () => { feedback('close'); onClose(); };
  const content = <><div className={`sheet-header${navigation==='back'?' sheet-header--back':''}`}>{navigation==='back'&&<button type="button" className="icon-button" aria-label="Go back" onClick={dismiss}><ArrowLeft size={22}/></button>}<h2 id={titleId}>{title}</h2>{navigation==='back'?<span aria-hidden="true"/>:<button type="button" className="icon-button" aria-label="Close" onClick={dismiss}><X size={22} /></button>}</div><div className="sheet-body">{children}</div></>;
  if (presentation === 'embedded') return <section className={'sheet sheet-embedded'+(className?' '+className:'')} aria-labelledby={titleId}>{content}</section>;
  return <dialog onPointerDownCapture={() => { pointerReturn.current = true; }} onKeyDownCapture={() => { pointerReturn.current = false; }} ref={ref} className={'sheet'+(className?' '+className:'')} aria-labelledby={titleId} onCancel={event => { if (event.target !== event.currentTarget) return; event.preventDefault(); event.stopPropagation(); dismiss(); }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss(); } }}>{content}</dialog>;
}
