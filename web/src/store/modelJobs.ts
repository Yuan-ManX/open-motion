import {create} from "zustand";
import {z} from "zod";

const task=z.object({
  jobId:z.string().uuid(),provider:z.enum(["meshy","tripo"]),
  status:z.enum(["queued","running","cancelled","failed","ready"]),progress:z.number().min(0).max(100),
});
export type ModelJob=z.infer<typeof task>;
export const useModelJobs=create<{items:Record<string,ModelJob[]>}>(()=>({items:{}}));

// Keep temporary download links out of project files, chat history and browser storage.
export function rememberModel(project:string,value:unknown) {
  const result=task.safeParse(value);
  if(!result.success)return;
  const job=result.data;
  useModelJobs.setState(({items})=>{
    const previous=items[project]??[];
    return {items:{...items,[project]:previous.some(item=>item.jobId===job.jobId)
      ?previous.map(item=>item.jobId===job.jobId?job:item):[job,...previous].slice(0,8)}};
  });
  return job;
}
