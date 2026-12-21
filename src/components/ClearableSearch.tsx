import {useRef, type ComponentPropsWithoutRef} from 'react';
import {X} from 'lucide-react';

type SearchProps = Omit<ComponentPropsWithoutRef<'input'>,'onChange'|'value'> & {
  value: string;
  onChange: (value: string) => void;
};

export function ClearableSearch({value,onChange,...props}:SearchProps){
  const field=useRef<HTMLInputElement>(null);
  return <>
    <input {...props} ref={field} value={value} onChange={event=>onChange(event.currentTarget.value)}/>
    {value && <button type="button" aria-label="Clear search" onMouseDown={event=>event.preventDefault()}
      onClick={()=>{onChange('');field.current?.focus({preventScroll:true});}}>
      <X size={16} strokeWidth={1.75} aria-hidden="true"/>
    </button>}
  </>;
}
