import {useRef,useState} from 'react';
import {avatarPresets} from '../shared/user-avatar';
import {api,ErrorBox} from './lib';
import {translateUiValue as ui} from './i18n';
export function AvatarContent({value,name}:{value?:string|null;name:string}){
 return value?.startsWith('data:image/')?<img src={value} alt={ui('用户头像')} style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'50%'}}/>: <>{value||name[0]}</>;
}
export default function UserAvatar({value,name,onSaved}:{value?:string|null;name:string;onSaved:()=>Promise<void>}){
 const [selected,setSelected]=useState(value||null),[busy,setBusy]=useState(false),[error,setError]=useState(''),input=useRef<HTMLInputElement>(null);
 async function upload(file?:File){if(!file)return;setBusy(true);setError('');try{
  if(file.size>=5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择小于5MB的PNG、JPEG或WebP图片');
  const image=await createImageBitmap(file);try{const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const size=Math.min(image.width,image.height);canvas.getContext('2d')!.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,256,256);const data=canvas.toDataURL('image/webp',.85);if(data.length>180000)throw Error('图片压缩后仍过大，请选择其他图片');setSelected(data)}finally{image.close()}
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <section className="preferences-section"><h3>{ui('个人头像')}</h3><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
 <div className="avatar" style={{width:64,height:64,fontSize:32,flexShrink:0}}><AvatarContent value={selected} name={name}/></div>
 {avatarPresets.map(avatar=><button key={avatar} disabled={busy} aria-label={ui('选择头像')+' '+avatar} aria-pressed={selected===avatar} onClick={()=>setSelected(avatar)} style={{fontSize:24,borderColor:selected===avatar?'var(--green)':undefined}}>{avatar}</button>)}
 <button disabled={busy} onClick={()=>input.current?.click()}>{ui('上传头像')}</button><button disabled={busy} onClick={()=>setSelected(null)}>{ui('恢复默认头像')}</button>
 <button className="primary" disabled={busy||selected===(value||null)} onClick={async()=>{setBusy(true);setError('');try{await api('/me/avatar','PUT',{avatar:selected});await onSaved()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>{ui(busy?'处理中':'保存头像')}</button>
 <input ref={input} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';void upload(file)}}/>
 </div><p className="help">{ui('支持小于5MB的图片，自动居中裁剪并压缩为256×256头像；保存后所有设备同步。')}</p>{error&&<ErrorBox message={ui(error)}/>}</section>;
}
