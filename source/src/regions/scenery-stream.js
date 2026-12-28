// Large static surfaces must not block collision cells, grove captures or
// input. Keep one transferable in flight, re-rank from the current frame and
// drop stale results instead of accumulating work during a fast turn.
export function sceneryStream(config,preview=false,makeWorker=()=>new Worker(new URL('./scenery-worker.js',import.meta.url),{type:'module'})){
  let worker,pending,ready,best,cave,failed=false;
  const dispose=()=>{
    worker?.terminate();
    worker=null;
    pending=ready=best=null;
  };
  const fail=()=>{failed=true;dispose();};
  try{
    worker=makeWorker();
    worker.onerror=worker.onmessageerror=fail;
    worker.onmessage=({data})=>{
      if(!worker)return;
      if('cave' in data){cave=data.cave;return;}
      if(data.key===pending){pending=null;ready=data;}
    };
    worker.postMessage({config,preview});
  }catch{fail();}
  return {
    dispose,
    cave:()=>cave,
    stats:()=>({worker:!!worker,failed,pending}),
    take(task,priority,build){
      if(!worker)return build();
      const key=task.id+'@'+task.origin.join(',');
      if(ready?.key===key){
        const {result}=ready;
        ready=null;
        return result;
      }
      if(!pending && (!best || best.priority>priority))best={key,priority,task};
      return null;
    },
    flush(){
      // Any unclaimed completion no longer belongs to the view or origin.
      ready=null;
      if(worker && best && !pending){
        pending=best.key;
        try{worker.postMessage(best);}catch{fail();}
      }
      best=null;
    }
  };
}
