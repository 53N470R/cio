// Small vector geometry gives the mark depth without a canvas or 3D runtime.
export function CioMark(){
  return <svg viewBox="0 0 48 54" fill="none" aria-hidden="true" focusable="false">
    <path d="M4 15 24 4 44 15 24 27Z" fill="#e1c79d" />
    <path d="m4 15 20 12v23L4 38Z" fill="#b88b5e" />
    <path d="m24 27 20-12v23L24 50Z" fill="#a96149" />
    <path d="m24 10 10 5-10 6-10-6Z" fill="#514437" />
    <path d="m14 15 10 6v-5l-5-3Z" fill="#7d6248" />
    <path d="m24 4 20 11-20 12L4 15Z" stroke="#f3dfbd" strokeWidth=".8" strokeLinejoin="round" />
    <path d="M24 28v21M5 16v21" stroke="#f2d3a6" strokeOpacity=".55" strokeWidth=".8" />
    <path d="m29 31 10-6m-10 12 10-6m-10 12 10-6" stroke="#f2c6a4" strokeWidth="1.2" strokeLinecap="round" />
    <text x="5.6" y="20" transform="matrix(.82 .49 0 1 4 15)" fill="#302a23" fontFamily="Georgia, serif" fontSize="22" fontWeight="700">A</text>
  </svg>;
}
