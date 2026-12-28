export const backup=new Map<string,string>();
export function safeRead(k:string){
  if(backup.has(k))return backup.get(k)!;
  try{return localStorage.getItem(k)}catch{return null}
}
export function safeWrite(k:string,v:string){
  try{localStorage.setItem(k,v);backup.delete(k);return true}
  catch{backup.set(k,v);return false}
}
export function remove(k:string){
  try{localStorage.removeItem(k)}catch{/* Session-only copy */}
  backup.delete(k);
}
