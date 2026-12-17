<script lang="ts">
  import {onDestroy} from 'svelte'
  import {formats} from './photo'
  import type {world} from './world'
  let {city,close,index=$bindable()}:{city:ReturnType<typeof world>,close:()=>void,index:number}=$props()
  let zoom=$state(1),ev=$state(0),grid=$state(false),busy=$state(false),status=$state('')
  let url=$state(''),filename=$state(''),alive=true
  onDestroy(()=>{
    alive=false
    if(url)URL.revokeObjectURL(url)
  })
  const format=$derived(formats[index])
  $effect(()=>city.configurePhoto(index,zoom,ev))
  async function save(){
    if(busy)return
    busy=true
    status='Rendering…'
    try{
      const data=await city.capturePhoto()
      if(!alive)return
      if(url)URL.revokeObjectURL(url)
      url=URL.createObjectURL(data)
      filename='Goteborg-'+new Date().toISOString().replace(/:/g,'-')+'.png'
      const a=document.createElement('a')
      a.href=url
      a.download=filename
      a.click()
      status=''
    }catch{status='Could not save. Try again.'}
    finally{busy=false}
  }
</script>
<div class="bar">
  <b>Photo mode</b>
  <span aria-live="polite">{status||format.width+' × '+format.height}
    {#if url&&!busy}<a href={url} download={filename}>Last PNG</a>{/if}</span>
  <button onclick={close}>Exit　×</button>
</div>
{#if grid}<div class="frame grid" aria-hidden="true"></div>{/if}
<div class="tools" role="group" aria-label="Photo settings">
  <select aria-label="Format" bind:value={index}>
    {#each formats as f,i}<option value={i}>{f.name}</option>{/each}
  </select>
  <label>Zoom {zoom.toFixed(1)}×<input type="range" min=".8" max="3" step=".1" bind:value={zoom}/></label>
  <label>Exposure {ev.toFixed(1)} EV<input type="range" min="-2" max="2" step=".1" bind:value={ev}/></label>
  <button aria-pressed={grid} onclick={()=>grid=!grid}>Grid</button>
  <button onclick={()=>{zoom=1;ev=0;city.resetPhoto();status=''}}>Reset</button>
  <button class="save" disabled={busy} onclick={save}>Save PNG</button>
</div>
<style>
.bar,.tools{position:fixed;color:white;display:flex;align-items:center;gap:12px}
.bar{top:0;left:0;right:0;height:54px;padding:0 16px}
a{color:white;margin-left:6px}
span{color:#bdcdd4;font-size:12px;margin-right:auto}
.tools{bottom:38px;left:50%;transform:translateX(-50%);background:#152831;border-radius:14px;padding:10px;white-space:nowrap}
button,select{border:none;background:#293f48;color:white;cursor:pointer;border-radius:8px;font:inherit;padding:10px 12px;color-scheme:dark}
button:hover{background:#36515d}
.save,button[aria-pressed=true]{background:#ff895c;color:#11232b}
label{display:grid;font-size:12px;gap:3px}
input{width:120px;accent-color:#ff895c;margin:0}
.grid{pointer-events:none;background:linear-gradient(to right,#ffffff80 1px,transparent 1px),linear-gradient(to bottom,#ffffff80 1px,transparent 1px);background-size:33.333333% 33.333333%}
@media(max-width:760px){.tools{flex-wrap:wrap;width:min(340px,92vw);gap:8px;justify-content:center;bottom:40px}input{width:108px}label{order:-1}button,select{padding:9px;font-size:12px}}
</style>
