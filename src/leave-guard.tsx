import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Modal } from './components';

type Source={dirty:boolean;busy:boolean;save:()=>Promise<boolean>;discard:()=>void};
const Guard=createContext<{source:React.MutableRefObject<Source|null>;request:(action:()=>void)=>void}|null>(null);
const independentlyTracked=(form:HTMLFormElement)=>form.matches('[data-unsaved-managed], [data-unsaved-ignore]');
export function useLeaveGuard(){return useContext(Guard)?.request??((action:()=>void)=>action());}
export function useUnsavedChanges(dirty:boolean,save:()=>Promise<boolean>,discard:()=>void,isBusy:()=>boolean=()=>false){
  const guard=useContext(Guard),latest=useRef({dirty,save,discard,isBusy});latest.current={dirty,save,discard,isBusy};
  useEffect(()=>{if(!guard)return;const source:Source={get dirty(){return latest.current.dirty;},get busy(){return latest.current.isBusy();},save:()=>latest.current.save(),discard:()=>latest.current.discard()};guard.source.current=source;return()=>{if(guard.source.current===source)guard.source.current=null;};},[guard?.source]);
}
export function LeaveGuardProvider({children}:{children:ReactNode}){
  const dirtyForms=useRef(new Set<HTMLFormElement>());
  useEffect(()=>{const changed=(event:Event)=>{const form=(event.target as HTMLElement).closest?.('form');if(form&&!independentlyTracked(form))dirtyForms.current.add(form);};document.addEventListener('input',changed);document.addEventListener('change',changed);return()=>{document.removeEventListener('input',changed);document.removeEventListener('change',changed);};},[]);
  const source=useRef<Source|null>(null),allow=useRef(false);
  const blocker=useBlocker(()=>!allow.current&&(source.current?.dirty===true||source.current?.busy===true));
  const [generic,setGeneric]=useState(false),[pending,setPending]=useState<{action:()=>void;cancel?:()=>void}|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
  function request(action:()=>void){
    if(source.current?.busy)return;
    // Managed forms use their current value comparison, never historical input events.
    for(const form of dirtyForms.current)if(!form.isConnected||independentlyTracked(form))dirtyForms.current.delete(form);
    if(source.current?.dirty){setGeneric(false);setError('');setPending({action});}
    else if(dirtyForms.current.size){setGeneric(true);setError('');setPending({action});}
    else action();
  }
  useEffect(()=>{if(blocker.state==='blocked'){
    if(source.current?.busy){blocker.reset();return;}
    if(!source.current?.dirty){blocker.proceed();return;}
    setGeneric(false);setError('');setPending({action:()=>blocker.proceed(),cancel:()=>blocker.reset()});
  }},[blocker.state,blocker.location?.key]);
  function cancel(){if(saving||source.current?.busy)return;pending?.cancel?.();setPending(null);}
  function proceed(){if(!pending||source.current?.busy)return;allow.current=true;const action=pending.action;dirtyForms.current.clear();setPending(null);action();setTimeout(()=>{allow.current=false;},0);}
  function discardAndLeave(){if(saving||source.current?.busy)return;source.current?.discard();proceed();}
  useEffect(()=>{function unload(event:BeforeUnloadEvent){if(source.current?.dirty||source.current?.busy){event.preventDefault();event.returnValue='';}}window.addEventListener('beforeunload',unload);return()=>window.removeEventListener('beforeunload',unload);},[]);
  async function saveAndLeave(){if(!pending||saving||source.current?.busy)return;setSaving(true);try{if(await source.current?.save())proceed();else{pending.cancel?.();setPending(null);}}catch{setError('저장하지 못했습니다. 다시 시도해 주세요.');}finally{setSaving(false);}}
  return <Guard.Provider value={{source,request}}>{children}{pending&&<Modal title={generic?'입력 중인 내용을 버릴까요?':'작성 중인 장부를 저장할까요?'} onClose={cancel}><p>{generic?'변경한 입력이 있습니다. 계속 작성하거나 입력을 버리고 이동할 수 있습니다.':'저장하지 않은 입력이 있습니다. 저장한 뒤 이동하거나 입력을 버리고 이동할 수 있습니다.'}</p>{error&&<p role="alert" className="error">{error}</p>}<div className="actions"><button disabled={saving} onClick={cancel}>계속 작성</button><button disabled={saving} onClick={discardAndLeave}>버리고 이동</button>{!generic&&<button className="primary" disabled={saving} onClick={()=>void saveAndLeave()}>{saving?'저장 중…':'저장 후 이동'}</button>}</div></Modal>}</Guard.Provider>;
}
