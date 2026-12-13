import {memo,useRef,useState,type RefObject} from 'react';
import {AlignLeft,AlignCenter,AlignRight,ListOrdered,List,IndentDecrease,IndentIncrease,Bold,Italic,Underline,Undo,Redo,Quote,FileCode,Link} from 'lucide-react';

const tools=[
  ['Bold',Bold,'bold'],['Italic',Italic,'italic'],['Underline',Underline,'underline'],
  ['Numbered list',ListOrdered,'insertOrderedList'],['Bulleted list',List,'insertUnorderedList'],
  ['Decrease indent',IndentDecrease,'outdent'],['Increase indent',IndentIncrease,'indent'],
  ['Quote',Quote,'formatBlock','BLOCKQUOTE'],['Code block',FileCode,'formatBlock','PRE'],
  ['Undo',Undo,'undo'],['Redo',Redo,'redo'],
] as const;

export default memo(function FormattingToolbar({editor}:{editor:RefObject<HTMLDivElement|null>}){
  const [alignment,setAlignment]=useState(0);
  const [heading,setHeading]=useState(0);
  const [error,setError]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const range=useRef<Range|null>(null);
  const Align=[AlignLeft,AlignCenter,AlignRight][alignment];

  function apply(command:string,value?:string){
    editor.current?.focus();
    document.execCommand(command,false,value);
  }
  function link(){
    const selection=window.getSelection();
    const selected=selection?.rangeCount?selection.getRangeAt(0):null;
    if(!selected || !editor.current?.contains(selected.commonAncestorContainer) || !selected.toString().trim()){
      setError('Select the message text you want to link.');
      return;
    }
    setError('');
    range.current=selected.cloneRange();
    dialog.current?.showModal();
  }

  return <>
    <div className="format-tools" role="group" aria-label="Formatting" onMouseDown={e=>e.preventDefault()}>
      <button title="Cycle paragraph style" aria-label="Paragraph style" onClick={()=>{
        const next=(heading+1)%3;
        setHeading(next);
        apply('formatBlock',['P','H1','H2'][next]);
      }}>{['P','H1','H2'][heading]}</button>
      {tools.map(([label,Icon,command,value])=><button key={label} title={label} aria-label={label}
        onClick={()=>apply(command,value)}><Icon size={16}/></button>)}
      <button title="Cycle alignment" aria-label="Alignment" onClick={()=>{
        const next=(alignment+1)%3;
        setAlignment(next);
        apply(['justifyLeft','justifyCenter','justifyRight'][next]);
      }}><Align size={16}/></button>
      <button title="Add link" aria-label="Add link" onClick={link}><Link size={16}/></button>
    </div>
    {error && <p role="alert" className="notice">{error}<button className="text-btn" onClick={()=>setError('')}>Dismiss</button></p>}
    <dialog ref={dialog} aria-label="Add link">
      <form onSubmit={e=>{
        e.preventDefault();
        const url=String(new FormData(e.currentTarget).get('url'));
        dialog.current?.close();
        editor.current?.focus();
        const selection=window.getSelection();
        if(selection && range.current){
          selection.removeAllRanges();
          selection.addRange(range.current);
          apply('createLink',url);
        }
        e.currentTarget.reset();
      }}>
        <h2>Add link</h2>
        <label className="block mt-4">Web address
          <input name="url" className="field w-full mt-2" type="url" required pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" placeholder="https://"/>
        </label>
        <div className="dialog-actions"><button type="button" className="btn" onClick={()=>dialog.current?.close()}>Cancel</button>
          <button className="btn primary">Add link</button>
        </div>
      </form>
    </dialog>
  </>;
});
