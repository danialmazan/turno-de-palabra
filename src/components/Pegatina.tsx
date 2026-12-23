/** Caricatura propia en SVG: pide la palabra, pero tiene el micrófono apagado. */
export function Pegatina() {
  const T = "#231815", PELO = "#2e211d", BRILLO = "#5b4338", PIEL = "#efc3a0", JERSEY = "#85878b";
  return (
    <div className="pegatina" aria-hidden="true">
      <svg viewBox="0 0 256 270">
        <defs><filter id="borde" x="-15%" y="-15%" width="130%" height="130%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="6" result="g" /><feFlood floodColor="#fff" /><feComposite in2="g" operator="in" result="b" />
          <feDropShadow in="b" dx="0" dy="5" stdDeviation="5" floodOpacity=".35" result="s" /><feMerge><feMergeNode in="s" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter></defs>
        <g filter="url(#borde)" stroke={T} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <g transform="translate(22 -10)"><g className="brazo">
            <path d="M172 232 L197 154 L223 160 L204 262 L176 262Z" fill={JERSEY} />
            <path d="M194 156 L197 143 L225 149 L223 163Z" fill="#a9c4e2" />
            <path d="M198 145 C191 131 193 121 199 121 L201 101 C202 93 211 93 211 101 L211 117 C225 115 231 127 225 149Z" fill={PIEL} />
          </g></g>
          {/* melena por detrás */}
          <path d="M62 128 C44 118 44 96 54 84 C46 62 62 40 82 38 C94 18 128 14 146 26 C168 24 186 42 184 62 C198 74 198 96 190 106 C200 122 192 144 178 146 C174 158 160 162 152 156 L88 150 C72 152 60 142 62 128Z" fill={PELO} />
          <path d="M34 268 C34 218 62 202 94 196 L146 196 C180 202 206 220 206 268Z" fill={JERSEY} />
          <path d="M102 160 L100 196 C110 214 130 214 140 196 L138 160Z" fill="#dda985" />
          <path d="M92 190 L82 206 L112 232 L120 214 L128 232 L158 206 L148 190 C142 206 130 212 120 214 C110 212 98 206 92 190Z" fill="#a9c4e2" />
          <path d="M80 208 C92 232 106 240 120 240 C134 240 148 232 160 208" fill="none" strokeWidth="3" />
          <ellipse cx="172" cy="116" rx="9" ry="14" fill={PIEL} />
          <path d="M72 88 C72 52 168 52 168 88 C172 130 158 178 120 180 C84 178 68 130 72 88Z" fill={PIEL} />
          {/* flequillo ondulado, con la raya a un lado */}
          <path d="M68 116 C60 98 62 78 72 68 C72 50 94 38 112 42 C132 32 162 42 168 62 C180 74 182 98 174 112 C172 96 166 86 156 80 C144 82 134 78 126 70 C114 82 98 84 86 82 C76 90 70 102 68 116Z" fill={PELO} />
          <g fill="none" stroke={BRILLO} strokeWidth="3.5"><path d="M82 60 C92 50 102 50 112 54 M124 46 C138 46 150 54 154 66 M172 84 C180 90 182 100 178 110 M60 92 C54 100 56 110 62 116 M96 34 C104 28 116 26 126 30" /></g>
          <path d="M80 93 C88 85 100 86 107 92 M133 92 C140 86 152 85 160 93" fill="none" stroke={PELO} strokeWidth="6.5" />
          <g className="ojos" stroke="none" fill={T}><ellipse cx="96" cy="111" rx="5" ry="6.5" /><ellipse cx="144" cy="111" rx="5" ry="6.5" /></g>
          <g fill="#fff" fillOpacity=".2" strokeWidth="5" stroke="#33221c"><circle cx="96" cy="111" r="18.5" /><circle cx="144" cy="111" r="18.5" /><path d="M114 108 C118 103 122 103 126 108 M78 107 L69 103 M162 107 L172 103" fill="none" /></g>
          <path d="M120 116 C116 126 112 133 121 135" fill="none" strokeWidth="3.5" />
          <g className="boca"><path d="M104 152 C112 146 128 146 136 152 C132 166 108 166 104 152Z" fill="#7a1f24" /><path d="M109 151 C116 148 124 148 131 151 L128 155 L112 155Z" fill="#fff" stroke="none" /></g>
          <g className="veto"><circle cx="52" cy="218" r="34" fill="#fff" stroke="none" /><rect x="43" y="196" width="18" height="29" rx="9" fill="#6b7280" strokeWidth="3" /><path d="M36 214 C36 236 68 236 68 214 M52 231 V240 M43 240 H61" fill="none" strokeWidth="3.5" />
            <g fill="none" stroke="#e01b2f" strokeWidth="8"><circle cx="52" cy="218" r="32" /><path d="M30 195 L74 241" /></g></g>
        </g>
      </svg>
    </div>
  );
}
