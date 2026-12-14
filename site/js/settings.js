// Player settings saved in localStorage
export const settings = {
  invertY: localStorage.getItem('bh_invert_y') === '1',
};
export function setInvertY(v) {
  settings.invertY = !!v;
  localStorage.setItem('bh_invert_y', v ? '1' : '0');
}
