<script lang="ts">
  import {finishes,type Finish} from './weatherSurface'
  import {seasons,type Season} from './foliage'
  import {onDestroy} from 'svelte'
  import {presets,fetchWeather,type Weather,type Preset} from './climate'
  import type {world} from './world'
  let {city,observing}:{city:ReturnType<typeof world>,observing:boolean}=$props()
  let photographic=$state(true)
  let surface=$state<Finish>('Automatic')
  let foliage=$state<Season>('Summer')
  let open=$state(false),reflections=$state(true),photos=$state(true),moving=$state(true),mode=$state<Preset>('Daylight')
  let clock=$state(''),status=$state(''),weather=$state<Weather>()
  let refresh:number,minute:number,request:AbortController|undefined
  const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',hour:'2-digit',minute:'2-digit'})
  function apply(){
    clock=local.format(new Date())
    city.conditions(mode,weather)
  }
  async function observe(){
    request?.abort()
    const active=request=new AbortController()
    status='Fetching weather…'
    try{
      const data=await fetchWeather(AbortSignal.any([active.signal,AbortSignal.timeout(9000)]))
      if(active.signal.aborted)return
      weather=data
      status=Math.round(data.temperature)+' °C · '+Math.round(data.cloud*100)+'% cloud · '+data.precipitation+' mm'
    }catch{
      if(active.signal.aborted)return
      status=weather?'Weather offline · Last reading':'Weather offline · Clear sky'
    }
    apply()
  }
  function stop(){
    request?.abort()
    clearInterval(refresh)
    clearInterval(minute)
  }
  function choose(p:Preset){
    stop()
    mode=p
    weather=undefined
    apply()
    if(p==='Live Göteborg'){
      observe()
      refresh=window.setInterval(observe,900000)
      minute=window.setInterval(apply,60000)
    }
  }
  onDestroy(stop)
</script>
<div class="city">
  <button class="toggle" aria-expanded={open} onclick={()=>open=!open}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>
    {mode==='Live Göteborg'?clock+' · Live':mode}　{open?'−':'+'}
  </button>
  {#if open}
    <div class="panel">
      {#if observing}<small>Simulation paused in city data view</small>{:else}
      <label><input type="checkbox" checked={moving} onchange={e=>{moving=e.currentTarget.checked;city.movement(moving)}}/>City activity</label>
      <small>Simulated traffic, people and transit</small>{/if}
      <label class="photo"><input type="checkbox" checked={photos} onchange={e=>{photos=e.currentTarget.checked;city.imagery(photos)}}/>Aerial imagery</label>
      <small>Central Göteborg · April 2021</small>
      <label class="photo"><input type="checkbox" checked={reflections} onchange={e=>{reflections=e.currentTarget.checked;city.reflections(reflections)}}/>Water reflections</label>
      <small>Reflect the skyline and bridge</small>
      {#if city.supportsPhoto}
        <label class="photo"><input type="checkbox" checked={photographic} onchange={e=>{photographic=e.currentTarget.checked;city.photographic(photographic)}}/>Photographic rendering</label>
        <small>Contact shadows, light bloom and colour grading</small>
      {/if}
      <label class="photo">Foliage
        <select bind:value={foliage} onchange={e=>city.season(e.currentTarget.value as Season)}>
          {#each seasons as season}<option value={season}>{season}</option>{/each}
        </select>
      </label>
      <label class="photo">Surfaces
        <select bind:value={surface} onchange={e=>city.surface(e.currentTarget.value as Finish)}>
          {#each finishes as finish}<option value={finish}>{finish}</option>{/each}
        </select>
      </label>
      <div class="choices">
        {#each presets as p}
          <button aria-pressed={mode===p} onclick={()=>choose(p)}>{p}</button>
        {/each}
      </div>
      {#if mode==='Live Göteborg'}
        <small aria-live="polite">{status}</small>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather by Open-Meteo</a>
      {/if}
    </div>
  {/if}
</div>
<style>
.city{position:fixed;right:20px;top:76px;display:grid;justify-items:end;gap:6px;z-index:3}
button,.panel{background:#11232bf5;color:white;border:0;border-radius:14px;box-shadow:0 6px 24px #102e4330}
button{font:inherit;cursor:pointer;padding:12px 15px}
.toggle,label{display:flex;align-items:center;gap:9px}
svg{width:18px;height:18px;color:#ff9869}
.panel{padding:16px;width:238px;max-height:calc(100dvh - 180px);overflow:auto}
.photo{margin-top:14px}
select{font:inherit;margin-left:auto;background:#243944;color:white;border:1px solid #ffffff35;padding:5px 8px;border-radius:7px;color-scheme:dark}
input{accent-color:#ff8456;width:17px;height:17px;margin:0}
small,a{display:block;color:#ccdae1;margin-top:8px;font-size:12px}
.choices{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:16px}
.choices button:last-child:nth-child(odd){grid-column:span 2}
.choices button{padding:11px 3px;border-radius:8px;background:#ffffff12;font-size:13px}
.choices button:hover{background:#ffffff24}
.choices button[aria-pressed=true]{color:#10232c;background:#ff8456}
@media(max-width:720px){.city{right:8px;top:64px}.toggle{font-size:12px;padding:12px 8px;gap:4px}}
</style>
