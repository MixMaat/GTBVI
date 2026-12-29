// A single private photo, compressed to the window size before storage.
// LocalStorage is deliberately bounded; never send image data through Studio or multiplayer.
export const photoKey='gtb-training-custom-photo-v1';
export const customWindow={x:264,y:112,width:1389,height:736} as const;
const root=`${import.meta.env.BASE_URL}assets/training/`;
export const customPreview=`${root}training-custom-preview.webp`;
export function readCustomPhoto():string|null {try{const v=localStorage.getItem(photoKey);return v?.startsWith('data:image/jpeg;base64,')?v:null;}catch{return null;}}
export function drawCover(g:CanvasRenderingContext2D,im:HTMLImageElement,x:number,y:number,w:number,h:number):void {
  const ratio=Math.max(w/im.naturalWidth,h/im.naturalHeight),sw=w/ratio,sh=h/ratio;
  g.drawImage(im,(im.naturalWidth-sw)/2,(im.naturalHeight-sh)/2,sw,sh,x,y,w,h);
}
function load(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Afbeelding kan niet worden geopend.'));im.src=src;});}
export async function saveCustomPhoto(file:File):Promise<void>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('Kies een JPG, PNG of WebP van maximaal 20 MB.');
  const url=URL.createObjectURL(file);
  try{const im=await load(url);if(!im.naturalWidth||!im.naturalHeight)throw Error('Ongeldige afbeelding.');
    const canvas=document.createElement('canvas');canvas.width=customWindow.width;canvas.height=customWindow.height;
    const g=canvas.getContext('2d');if(!g)throw Error('Afbeelding verwerken niet mogelijk.');g.fillStyle='#10101a';g.fillRect(0,0,canvas.width,canvas.height);drawCover(g,im,0,0,canvas.width,canvas.height);
    let data=canvas.toDataURL('image/jpeg',.80);if(data.length>800000)data=canvas.toDataURL('image/jpeg',.55);
    if(!data.startsWith('data:image/jpeg;base64,')||data.length>800000)throw Error('Foto te groot na verkleinen.');
    localStorage.setItem(photoKey,data);
  }finally{URL.revokeObjectURL(url);}
}
export function refreshCustomTile(tile:HTMLImageElement):void {
  const photo=readCustomPhoto();tile.src=customPreview;if(!photo)return;
  void Promise.all([load(photo),load(`${root}training-custom-frame.webp`)]).then(([im,frame])=>{
    if(readCustomPhoto()!==photo)return;
    const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d');if(!g)return;
    g.scale(1/3,1/3);drawCover(g,im,customWindow.x,customWindow.y,customWindow.width,customWindow.height);g.drawImage(frame,0,0,1920,1080);tile.src=c.toDataURL('image/jpeg',.85);
  }).catch(()=>{});
}
export function customPhotoControls(refresh:()=>void):HTMLElement {
  const box=document.createElement('div');box.className='gtb-custom-photo';
  const label=document.createElement('p');label.textContent='Eigen uitzicht: kies een foto voor het raam. Alleen op dit apparaat bewaard.';
  const file=document.createElement('input');file.type='file';file.setAttribute('aria-label','Eigen trainingsfoto');file.accept='image/jpeg,image/png,image/webp';file.hidden=true;
  const choose=document.createElement('button');choose.type='button';choose.textContent='Foto kiezen';choose.onclick=()=>file.click();
  const reset=document.createElement('button');reset.type='button';reset.textContent='Standaarduitzicht herstellen';
  const status=document.createElement('p');status.setAttribute('role','status');
  const update=()=>{reset.disabled=!readCustomPhoto();refresh();};reset.disabled=!readCustomPhoto();
  file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f)return;choose.disabled=reset.disabled=true;try{await saveCustomPhoto(f);status.textContent='Foto bewaard. Kies de tegel Eigen uitzicht om ermee te trainen.';}catch(e){status.textContent=`Foto niet bewaard: ${String(e)}`;}finally{choose.disabled=false;update();}};
  reset.onclick=()=>{try{localStorage.removeItem(photoKey);status.textContent='Standaarduitzicht hersteld.';update();}catch(e){status.textContent=String(e);}};
  box.append(label,file,choose,reset,status);return box;
}
