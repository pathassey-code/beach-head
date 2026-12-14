let invertY=false;try{invertY=localStorage.getItem('bh_invert_y')==='1';}catch(_){}
export const settings={invertY};
export function setInvertY(v){settings.invertY=!!v;try{localStorage.setItem('bh_invert_y',v?'1':'0');}catch(_){}}
