import type {ReactElement} from 'react';
export const footerGroups:{title:string;links:string[][]}[];
export const footerNotices:string[][];
export function footerThemeControl():ReactElement;
export function siteFooter(currentPath?:string,options?:{learningControls?:boolean;themeControl?:boolean}):ReactElement;
