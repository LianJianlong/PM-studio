import {z} from 'zod';

export const layoutFont=z.enum(['Arial','Times New Roman','Songti SC','Heiti SC','Kaiti SC','Microsoft YaHei','SimSun','SimHei','Noto Sans CJK SC','Noto Serif CJK SC']);
export const documentLayoutContext=z.object({
  blocks:z.array(z.object({number:z.number().int().positive(),kind:z.enum(['paragraph','heading','protected']),text:z.string().max(800),level:z.number().int().min(1).max(6).optional()})).max(400),
  indexes:z.array(z.enum(['contents','figures','tables'])).max(3),
  truncated:z.boolean()
}).strict();

const blockEdit=z.object({
  number:z.number().int().nonnegative(),
  title:z.string().trim().min(1).max(300).optional(),
  level:z.number().int().min(0).max(6).optional(),
  font:layoutFont.optional(),
  size:z.number().int().min(8).max(72).optional()
}).strict().refine(edit=>edit.title!==undefined||edit.level!==undefined||edit.font!==undefined||edit.size!==undefined);
export const documentLayoutPlan=z.object({
  font:layoutFont.optional(),
  size:z.number().int().min(8).max(72).optional(),
  edits:z.array(blockEdit).max(80).default([]),
  indexes:z.array(z.object({
    kind:z.enum(['contents','figures','tables']),
    action:z.enum(['ensure','remove']),
    title:z.string().trim().min(1).max(100).optional(),
    depth:z.number().int().min(1).max(6).optional()
  }).strict()).max(3).default([])
}).strict();
export type DocumentLayoutPlan=z.infer<typeof documentLayoutPlan>;
