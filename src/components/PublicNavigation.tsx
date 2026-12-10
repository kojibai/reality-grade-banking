import type {ReactNode} from 'react';
import {publicDestinations} from './public-navigation.mjs';
import './public-navigation.css';

export function PublicNavigation({current,omitCurrent=false,className,children}:{
  current?:string;
  omitCurrent?:boolean;
  className?:string;
  children?:ReactNode;
}) {
  return <nav className={className ? 'public-navigation '+className : 'public-navigation'} aria-label="Main navigation">
    {publicDestinations.filter(({href})=>!omitCurrent||href!==current).map(({href,label})=>
      <a key={href} href={href} aria-current={current===href?'location':undefined}>{label}</a>
    )}
    {children}
  </nav>;
}
