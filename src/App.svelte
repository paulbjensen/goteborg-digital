<script lang="ts">
  import Photo from './Photo.svelte'
  import {formats} from './photo'
  let photo=$state(false),index=$state(0)
  function togglePhoto(){
    if(!city||loading||!s.active&&!photo)return
    if(photo)city.closePhoto()
    else city.openPhoto()
    photo=!photo
  }
  function shortcut(e:KeyboardEvent){
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
    if(e.code==='KeyP'||(photo&&e.code==='Escape')){
      e.preventDefault()
      e.stopImmediatePropagation()
      togglePhoto()
    }
  }
  import {shots,type TourState} from './tour'
  let tour=$state.raw<TourState|null>(null)
  import {loadTerrain} from './terrain'
  import Twin from './Twin.svelte'
  import CityControls from './CityControls.svelte'
  import {onMount} from 'svelte'
  import {world,places,type Stats} from './world'
  import type {HUD} from './drive'
  import {length} from './route'
  let hud=$state<HUD|null>(null),loading=$state(false),error=$state(false)
  async function drive(watch=false){
    twinOpen=false
    loading=true
    error=false
    try{await city.drive(watch)}catch(e){console.error(e);error=true}
    finally{loading=false}
  }
  let canvas:HTMLCanvasElement
  let city=$state<ReturnType<typeof world>>()!
  let s=$state<Stats>({active:0,fps:0,mb:0,failed:0,pending:0,alt:0,ground:null})
  let twinOpen=$state(false)
  let details=$state(false),failed=$state(false),selected=$state(0)
  onMount(()=>{
    window.addEventListener('keydown',shortcut,true)
    let alive=true
    loadTerrain().catch(e=>console.warn(e)).then(()=>{
      if(!alive)return
      try{city=world(canvas,v=>s=v,h=>hud=h,t=>tour=t)}catch(e){failed=true;console.error(e)}
    })
    return ()=>{window.removeEventListener('keydown',shortcut,true);alive=false;city?.dispose()}
  })
</script>
<div class:studio={photo} style:--ratio={formats[index].width/formats[index].height}>
<canvas class:frame={photo} bind:this={canvas} aria-label="Interactive 3D map of Gothenburg"></canvas>
{#if photo&&city}<Photo {city} bind:index close={togglePhoto}/>{/if}
</div>
<div hidden={photo}>
<header><svg width="32" height="32" viewBox="0 0 32 32" fill="#ff7240" aria-hidden="true"><path d="M1 22 11 4h7L8 22zM12 22 22 4h7L19 22zM1 25h29v4H1z"/></svg>Göteborg Digital
<button class="shutter" aria-label="Photo mode" title="Photo mode (P)" disabled={!city||loading||!s.active} onclick={togglePhoto}>
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4q1 0 1 1v12q0 1-1 1H3q-1 0-1-1V7q0-1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>
</button></header>
<aside>
<button title="Ground elevation at map centre (RH 2000) and rendering statistics" aria-expanded={details} onclick={()=>details=!details}><i class:warn={s.failed}></i>{!city?'Loading…':s.ground===null?'No height':s.ground.toFixed(1)+' m'} · {s.active} tiles　{s.fps} fps</button>
{#if details}<div>{hud?'Ground beneath car':'Ground at centre'} · RH 2000<br/>{s.mb} MB map buffers<br/>{s.alt} m altitude<br/>{s.pending} requests<br/>{s.failed} unavailable</div>{/if}
{#if s.failed}<button onclick={()=>city?.retry()}>Retry missing tiles</button>{/if}
</aside>
{#if city}
  <CityControls {city} observing={twinOpen}/>
  <Twin {city} bind:open={twinOpen} driving={!!hud||!!tour}/>
{/if}
{#if failed}<strong>WebGL 2 is required to explore the city.</strong>
{:else if !s.active}<strong>{s.failed?'Map unavailable':'Loading city…'}</strong>
{:else if !hud&&!tour}<span aria-hidden="true"></span>{/if}
{#if tour}
  {#key tour.index}<div class="fade" style:opacity={Math.max(0,1-(1-tour.progress)*shots[tour.index].seconds/.65)} aria-hidden="true"></div>{/key}
  <div class="transport" role="group" aria-label="City tour">
    <div class="caption" aria-live="polite"><small>{tour.index+1} / {shots.length}</small>{shots[tour.index].name}</div>
    <button aria-label="Previous shot" title="Previous shot (←)" onclick={()=>city.skipShot(-1)}>‹</button>
    <button class="play" onclick={()=>city.pauseTour()}>{tour.paused?'Resume':'Pause'}</button>
    <button aria-label="Next shot" title="Next shot (→)" onclick={()=>city.skipShot(1)}>›</button>
    <button class="stop" onclick={()=>city.stopTour()}>End tour</button>
    <div class="elapsed" style:transform={'scaleX('+tour.progress+')'}></div>
  </div>
{:else if hud}
  <button class="exit" onclick={()=>city.end()}>End drive　Esc</button>
  {#if hud.watching}
    <div class="watch" role="group" aria-label="Watch drive controls">
      {#if hud.distance<length}
        <button onclick={()=>city.pauseDrive()}>{hud.paused?'Resume':'Pause'}</button>
        <button class="take" onclick={()=>city.takeover()}>Take over</button>
      {/if}
      <button onclick={()=>city.replay()}>Replay</button>
    </div>
  {/if}
  <article>
    <div>{hud.place} · {hud.view}</div>
    <b>{Math.abs(hud.speed)}</b> km/h　{hud.speed<0?'R':'D'}
    <progress max={length} value={hud.distance} aria-label="Route progress"></progress>
    {hud.watching&&hud.distance===length?'Journey complete':hud.watching&&hud.speed===0&&hud.distance>1&&!hud.paused?'Waiting for green':hud.contact?'Kerb · steer away':Math.ceil(length-hud.distance)+' m to Backaplan'}
  </article>
{:else if city}
  <button class="tour" disabled={loading||!s.active} onclick={()=>{twinOpen=false;city.startTour()}}>
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="#ff9869" d="M3 1L15 8 3 15Z"/></svg>City tour
  </button>
  <button class="watchStart" disabled={failed||loading||!s.active} onclick={()=>drive(true)}>Watch drive</button>
  <button class="start" disabled={failed||loading||!s.active} onclick={()=>drive()}>
    {loading?'Loading Polestar 2…':error?'Retry drive':'Test drive → Backaplan'}
  </button>
<section>
  <button aria-label="Face north" onclick={()=>city.north()}>N</button>
  <button title="Look towards the sun" aria-label="Skyline view" onclick={()=>city.skyline()}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 16h20M6 20h12M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2M21 7l-2 2"/></svg></button>
  <button aria-label="Zoom in" onclick={()=>city.zoom(.7)}>+</button>
  <button aria-label="Zoom out" onclick={()=>city.zoom(1.43)}>−</button>
</section>
<nav aria-label="Fly to">
  {#each places as place,i}
    <button aria-pressed={i===selected} onclick={()=>{selected=i;city.visit(i)}}>{place[0]}</button>
  {/each}
</nav>
{/if}
</div>
<footer><div>{photo?'Drag to orbit · Right-drag to pan · Esc exit':tour?'← / → Change shot · Esc exit':hud?.watching?'Centralstationen → Backaplan · R replay · Esc exit':hud?'WASD / arrows · Space brake · C camera · R reset · Esc exit':'Drag to orbit · Right-drag to pan · Scroll to zoom'}</div>
<a href="https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022.html">Göteborgs Stad</a> · <a href="https://opengeodata.goteborg.se/files/ortofoto/2021/ortofoto_2021.html">Ortofoto 2021</a> · <a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></footer>
<style>
:global(body){font:14px Arial,sans-serif;background:#dae5eb;color:white;overflow:hidden}
canvas{width:100vw;height:100dvh;display:block}
header,aside,nav,section,strong{position:fixed;background:#11232bf5;box-shadow:0 6px 24px #102e4330;border-radius:14px}
header{left:20px;top:20px;display:flex;align-items:center;gap:12px;padding:12px 19px;font-size:21px;letter-spacing:-.7px}
aside{z-index:4;right:20px;top:20px;font:12px monospace}
aside div{padding:0 15px 12px;line-height:1.75;color:#c5d5db}
i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#76dbac;margin-right:8px}
.warn{background:#ff7240}
nav button{white-space:nowrap}
nav,strong{left:50%;transform:translateX(-50%);padding:6px;bottom:54px;display:flex;max-width:92vw;overflow:auto}
strong{bottom:50%;padding:16px}
button{color:inherit;border:0;background:transparent;cursor:pointer;font:inherit;padding:14px 16px;border-radius:10px}
button:hover{background:#ffffff20}
button[aria-pressed=true]{background:#ff8456;color:#12242c}
section{right:20px;bottom:110px;display:grid;font-size:22px}
section button{padding:9px 14px}
section button:first-child{color:#ff9869;font:bold 16px Arial;padding-top:15px}
span{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:10px;height:10px;background:#ff692d;border:3px solid white;box-shadow:0 1px 5px #0006;border-radius:50%;pointer-events:none}
footer{position:fixed;bottom:0;left:0;right:0;background:#ffffffdf;color:#243942;padding:7px 15px;font-size:12px}
footer div{float:left}
footer{text-align:right}
a{color:inherit}
@media(max-width:720px){header{font-size:16px;left:8px;top:8px;padding:7px;gap:5px}aside{right:8px;top:8px;font-size:10px}footer div{display:none}footer{font-size:10px;text-align:center}nav{bottom:35px}button{padding:13px 10px}section{right:8px}}
.start,.exit,article{position:fixed;left:20px;top:86px;background:#11232bf5;box-shadow:0 6px 24px #102e4330}
.start{background:#ff8456;color:#12242c;font-weight:bold}
.start:hover{background:#ffa381}
.exit:hover{background:#244153}
article{top:auto;bottom:52px;padding:18px;border-radius:16px;min-width:190px}
article div{color:#ffd4bd}
article b{font-size:44px;font-weight:400}
progress{display:block;width:100%;height:7px;accent-color:#ff8456;margin:4px 0 10px}
@media(max-width:720px){.start,.exit{top:64px;left:8px}article{left:8px;bottom:35px}}
@media(max-width:420px){header{font-size:14px}header svg{width:24px;height:24px}aside button{padding:12px 6px}footer{font-size:9px}}
.tour,.transport{position:fixed;display:flex;align-items:center;background:#11232bf5;box-shadow:0 6px 24px #102e4330}
.tour{bottom:122px;left:20px;gap:9px}
.tour:hover{background:#244153}
.transport{left:50%;bottom:52px;transform:translateX(-50%);border-radius:14px;padding:6px;overflow:hidden;white-space:nowrap}
.transport button{font-size:23px;padding:8px 14px}
.transport .play,.transport .stop{font-size:14px;padding:12px;width:86px}
.transport .play{background:#ffffff18}
.transport .stop{color:#ffac84}
.caption{display:flex;gap:14px;align-items:center;padding:0 12px;min-width:175px}
.caption small{color:#ffac84;font-variant-numeric:tabular-nums}
.elapsed{position:absolute;bottom:0;left:0;width:100%;height:3px;background:#ff8456;transform-origin:left}
.fade{position:fixed;inset:0;background:#09121a;animation:reveal .75s ease-out;pointer-events:none}
@keyframes reveal{from{opacity:1}to{opacity:0}}
@media(max-width:720px){.tour{left:8px;bottom:106px}.transport{flex-wrap:wrap;width:265px;justify-content:center;bottom:40px}.caption{width:100%;justify-content:center;padding:7px}}
@media(prefers-reduced-motion:reduce){.fade{display:none}}
.watchStart,.watch{position:fixed;display:flex;background:#11232bf5;box-shadow:0 6px 24px #102e4330;border-radius:12px}
.watchStart{bottom:122px;left:151px}
.watchStart:hover{background:#244153}
.watch{bottom:52px;left:50%;transform:translateX(-50%);padding:5px;white-space:nowrap}
.take{background:#ff8456;color:#12242c}
.take:hover{background:#ffa381}
@media(max-width:820px){.watch{bottom:35px}article{bottom:104px}}
@media(max-width:720px){.watchStart{bottom:106px;left:122px}}
.shutter{display:grid;padding:5px;color:#ff9869}
.studio{position:fixed;inset:0;background:#09151b;--space:calc(100dvh - 166px)}
.studio :global(.frame){position:absolute;left:50%;top:calc(54px + var(--space)/2);transform:translate(-50%,-50%);width:min(100vw,calc(var(--space)*var(--ratio)));height:min(calc(100vw / var(--ratio)),var(--space))}
@media(max-width:760px){.studio{--space:calc(100dvh - 220px)}}
@media(max-width:450px){.shutter{position:fixed;right:8px;bottom:165px;background:#11232bf5;padding:11px}}
</style>
