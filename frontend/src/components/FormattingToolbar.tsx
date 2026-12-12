import { memo, useState } from 'react';
import { AlignLeft, AlignCenter, AlignRight, ListOrdered, List, IndentDecrease, IndentIncrease, Type, ChevronDown, Undo, Redo, Quote, FileCode, Link } from 'lucide-react';

export default memo(function FormattingToolbar() {
  const [alignIndex, setAlignIndex] = useState(0);
  const [headingIndex, setHeadingIndex] = useState(0);
  return (
  <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex flex-wrap items-center gap-2 sm:gap-3 text-gray-600 p-2.5 sm:px-6 mb-4 w-full">
    <button aria-label="Undo" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('undo'); }} className="hover:text-gray-600"><Undo size={18} strokeWidth={1.5} /></button>
    <button aria-label="Redo" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('redo'); }} className="hover:text-gray-600"><Redo size={18} strokeWidth={1.5} /></button>

    <div className="w-px h-5 bg-gray-200 mx-1"></div>

    <button aria-label="Paragraph style" onMouseDown={e => e.preventDefault()} onClick={(e) => {
      e.preventDefault();
      const next = (headingIndex + 1) % 3;
      setHeadingIndex(next);
      document.execCommand('formatBlock', false, ['P', 'H1', 'H2'][next]);
    }} className="flex items-center hover:text-gray-600 space-x-1">
       <Type size={18} strokeWidth={1.5} />
       <span className="text-xs font-bold w-4">{['P', 'H1', 'H2'][headingIndex]}</span>
       <ChevronDown size={14} />
    </button>

    <div className="w-px h-5 bg-gray-200 mx-1"></div>

    <button aria-label="Bold" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('bold'); }} className="hover:text-gray-800 text-[15px] font-bold font-serif text-gray-600">B</button>
    <button aria-label="Italic" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('italic'); }} className="hover:text-gray-800 text-[15px] italic font-serif text-gray-600">I</button>
    <button aria-label="Underline" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('underline'); }} className="hover:text-gray-800 text-[15px] underline font-serif text-gray-600">U</button>

    <div className="w-px h-5 bg-gray-200 mx-1"></div>

    <button aria-label="Alignment" onMouseDown={e => e.preventDefault()} onClick={(e) => {
      e.preventDefault();
      const next = (alignIndex + 1) % 3;
      setAlignIndex(next);
      document.execCommand(['justifyLeft', 'justifyCenter', 'justifyRight'][next]);
    }} className="flex items-center hover:text-gray-600 space-x-1">
       {alignIndex === 0 && <AlignLeft size={18} strokeWidth={1.5} />}
       {alignIndex === 1 && <AlignCenter size={18} strokeWidth={1.5} />}
       {alignIndex === 2 && <AlignRight size={18} strokeWidth={1.5} />}
       <ChevronDown size={14} />
    </button>

    <div className="w-px h-5 bg-gray-200 mx-1"></div>

    <button aria-label="Numbered list" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('insertOrderedList'); }} className="hover:text-gray-600"><ListOrdered size={18} strokeWidth={1.5} /></button>
    <button aria-label="Bulleted list" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('insertUnorderedList'); }} className="hover:text-gray-600"><List size={18} strokeWidth={1.5} /></button>
    <button aria-label="Decrease indent" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('outdent'); }} className="hover:text-gray-600"><IndentDecrease size={18} strokeWidth={1.5} /></button>
    <button aria-label="Increase indent" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('indent'); }} className="hover:text-gray-600"><IndentIncrease size={18} strokeWidth={1.5} /></button>
    <button aria-label="Quote" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('formatBlock', false, 'BLOCKQUOTE'); }} className="hover:text-gray-600"><Quote size={18} strokeWidth={1.5} /></button>
    <button aria-label="Code block" onMouseDown={e => e.preventDefault()} onClick={(e) => { e.preventDefault(); document.execCommand('formatBlock', false, 'PRE'); }} className="hover:text-gray-600"><FileCode size={18} strokeWidth={1.5} /></button>
    <button aria-label="Add link" onMouseDown={e => e.preventDefault()} onClick={(e) => {
      e.preventDefault();
      const selection = window.getSelection();
      if (!selection || selection.toString().trim().length === 0) {
        alert("Please highlight the text you want to link first.");
        return;
      }
      const url = prompt('Enter link URL:', 'https://');
      if (url && /^https?:\/\//i.test(url)) document.execCommand('createLink', false, url);
    }} className="hover:text-gray-600"><Link size={18} strokeWidth={1.5} /></button>
  </div>
  );
});
