import {z} from 'zod';
export const avatarPresets=['👷','👩‍💼','👨‍💼','🧑‍🔧','🏗️','🌿','🌟','🐼'] as const;
export const userAvatar=z.union([z.null(),z.enum(avatarPresets),z.string().max(180000).refine(value=>{
 const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match)return false;
 // Only raster payloads; remote URLs, SVG and HTML are never accepted.
 return match[1]==='png'?match[2].startsWith('iVBORw0KGgo'):match[1]==='jpeg'?match[2].startsWith('/9j/'):match[2].startsWith('UklGR');
},'请选择有效的PNG、JPEG或WebP头像')]);
