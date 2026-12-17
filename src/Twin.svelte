<script lang="ts">
  import {onMount} from 'svelte'
  import type {world} from './world'
  import type {Proposal} from './overlay'
  import {baseline,type Pin,type Snapshot} from './feeds'
  let {city,open=$bindable(false),driving}:{city:ReturnType<typeof world>,open:boolean,driving:boolean}=$props()
  let tab=$state('Reports'),roads=$state<Pin[]>([]),transport=$state<Pin[]>([])
  let reports=$state('Checking reports…'),vehicles=$state('Checking positions…')
  let maps=$state<Snapshot[]>([]),mapStatus=$state('Checking OpenFreeMap…')
  let selected=$state(''),height=$state(60),plan=$state<Proposal[]>([])
  let saved=$state(true)
  const storage='goteborg-digital.proposals.v1'
  const stamp=(n:number)=>new Date(n).toLocaleTimeString('sv-SE',{timeZone:'Europe/Stockholm',hour:'2-digit',minute:'2-digit'})
  const date=(id:string)=>id.slice(0,4)+'-'+id.slice(4,6)+'-'+id.slice(6,8)
  async function get(name:string,signal:AbortSignal){
    const res=await fetch('/api/twin/'+name,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])})
    if(!res.ok)throw Error('Offline')
    return res.json()
  }
  onMount(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(storage)??'[]')
      plan=data.filter((b:Proposal)=>[b.x,b.z,b.height].every(Number.isFinite)&&b.height>=10&&b.height<=250).slice(0,100)
    }catch{saved=false}
    const control=new AbortController()
    async function refresh(){
      try{
        const data=await get('maps',control.signal)
        maps=data.versions
        mapStatus=data.latest?'Checked '+stamp(Date.now()):'Offline · Saved maps'
      }catch{mapStatus='Offline · Bundled map'}
    }
    refresh()
    const timer=setInterval(refresh,6*3600000)
    return ()=>{clearInterval(timer);control.abort()}
  })
  $effect(()=>{
    const historical=open&&tab==='Archive'
    const version=historical&&selected?maps.find(m=>m.id===selected):maps[0]
    city.snapshot(version)
    city.observe(open)
  })
  $effect(()=>{
    city.layers.show(open&&tab==='Reports'?[...roads,...transport]:[])
    city.layers.plan(open&&tab==='Proposal'?plan:[])
  })
  $effect(()=>{
    if(!open||tab!=='Reports')return
    const controller=new AbortController()
    const {signal}=controller
    async function poll(name:'traffic'|'transit'){
      try{
        const data=await get(name,signal)
        if(signal.aborted)return
        if(name==='traffic'){
          roads=data.items
          reports=roads.length+' reports · '+stamp(data.at)
        }else{
          transport=data.items??[]
          vehicles=data.unconfigured?'Trafiklab key required':transport.length+' positions · '+stamp(data.at)
        }
      }catch{
        if(signal.aborted)return
        if(name==='traffic'){roads=[];reports='Road reports unavailable'}
        else{transport=[];vehicles='Positions unavailable'}
      }
    }
    poll('traffic');poll('transit')
    const a=setInterval(()=>poll('traffic'),120000),b=setInterval(()=>poll('transit'),30000)
    return ()=>{controller.abort();clearInterval(a);clearInterval(b);roads=[];transport=[];reports="Checking reports…";vehicles="Checking positions…"}
  })
  function change(next:Proposal[]){
    plan=next
    try{localStorage.setItem(storage,JSON.stringify(next));saved=true}catch{saved=false}
  }
</script>

{#if !driving}
<div class="twin">
  <button class="toggle" aria-expanded={open} onclick={()=>open=!open}>City data　{open?'−':'+'}</button>
  {#if open}
    <div class="sheet">
      <div class="tabs">
        {#each ['Reports','Archive','Proposal'] as label}
          <button aria-pressed={tab===label} onclick={()=>tab=label}>{label}</button>
        {/each}
      </div>
      {#if tab==='Reports'}
        <h3>Roads · 12 km radius</h3>
        <small>{reports} · <a href="https://sverigesradio.se/trafik" target="_blank" rel="noreferrer">Sveriges Radio</a></small>
        {#each roads as item}
          <button class="item" onclick={()=>city.locate(item.lat,item.lon)}>
            <b><i class:red={item.kind==='closure'}></i>{item.title} ↗</b>
            <small lang="sv">{item.detail}</small>
          </button>
        {/each}
        <h3><i class="blue"></i>Västtrafik</h3>
        <small>{vehicles} · <a href="https://www.trafiklab.se/" target="_blank" rel="noreferrer">Trafiklab</a></small>
        <p>Red marks closure notices, including scheduled work. Orange marks other disruptions. Blue shows recent vehicle positions.</p>
      {:else if tab==='Archive'}
        <h3>Central map snapshots</h3>
        <small>OpenFreeMap · {mapStatus}</small>
        {#each [...maps,{id:baseline,template:''}] as m,i}
          <button class="item" aria-pressed={(selected||maps[0]?.id||baseline)===m.id} onclick={()=>selected=m.id}>
            {date(m.id)} {i===0?' · Latest':''} {m.id===baseline?' · Bundled':''}
          </button>
        {/each}
        <p>Nine central tiles are archived when a new release is found. Surrounding tiles and custom landmarks can reflect the current city.</p>
      {:else}
        <h3>Future buildings · What if?</h3>
        <p>Pan the orange centre point to a site. Add a 30 × 30 m building to compare its height with the skyline.</p>
        <label>Height · {height} m<input type="range" min="10" max="250" step="5" bind:value={height}/></label>
        <button class="item" disabled={plan.length>=100} onclick={()=>change([...plan,{...city.centre(),height}])}>＋ Add building at centre</button>
        <button class="item" disabled={!plan.length} onclick={()=>change(plan.slice(0,-1))}>Undo last building</button>
        <p>{plan.length} hypothetical buildings · {saved?'Saved in this browser':'Session only'}. No planning or site checks.</p>
      {/if}
      <small>Simulated activity paused</small>
    </div>
  {/if}
</div>
{/if}
<style>
.twin{position:fixed;left:20px;top:142px;z-index:2;display:grid;justify-items:start;gap:6px;max-width:calc(100vw - 40px)}
.sheet,.toggle{color:white;background:#11232bf5;box-shadow:0 6px 24px #102e4330;border-radius:14px}
.sheet{padding:14px;width:min(290px,calc(100vw - 64px));max-height:calc(100dvh - 322px);overflow:auto}
button{color:inherit;font:inherit;background:#ffffff0c;cursor:pointer;border:none;padding:10px;border-radius:9px}
.toggle{padding:13px 16px}
.tabs{display:flex;gap:4px}
.tabs button{flex:1;font-size:13px}
button:hover{background:#34515e}
button[aria-pressed=true]{background:#ff9869;color:#10232b}
button:disabled{opacity:.52}
.item{display:block;width:100%;margin:8px 0;text-align:left}
small,p,a{color:#c4d6dc;font-size:12px;line-height:1.45}
small{display:block;margin-top:4px}
h3{font-size:15px;margin:17px 0 5px}
i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff9618;margin-right:8px}
.red{background:#ff4855}.blue{background:#19baff}
input{display:block;width:100%;accent-color:#ff9869;margin:12px 0}
@media(max-width:720px){.twin{left:8px;top:114px}.sheet{max-height:calc(100dvh - 266px)}}
</style>
