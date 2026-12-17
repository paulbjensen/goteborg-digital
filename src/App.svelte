<script lang="ts">
  import {onMount} from 'svelte'
  import {world,places,type Stats} from './world'
  let canvas:HTMLCanvasElement
  let city:ReturnType<typeof world>
  let s=$state<Stats>({active:0,fps:0,mb:0,failed:0,pending:0,alt:0})
  let details=$state(false),failed=$state(false),selected=$state(0)
  onMount(()=>{
    try{city=world(canvas,v=>s=v)}catch(e){failed=true;console.error(e)}
    return ()=>city?.dispose()
  })
</script>
<canvas bind:this={canvas} aria-label="Interactive 3D map of Gothenburg"></canvas>
<header><svg width="32" height="32" viewBox="0 0 32 32" fill="#ff7240" aria-hidden="true"><path d="M1 22 11 4h7L8 22zM12 22 22 4h7L19 22zM1 25h29v4H1z"/></svg>Göteborg Digital</header>
<aside>
<button aria-expanded={details} onclick={()=>details=!details}><i class:warn={s.failed}></i>{s.active} tiles　{s.fps} fps</button>
{#if details}<div>{s.mb} MB geometry<br/>{s.alt} m altitude<br/>{s.pending} requests<br/>{s.failed} unavailable</div>{/if}
{#if s.failed}<button onclick={()=>city?.retry()}>Retry missing tiles</button>{/if}
</aside>
{#if failed}<strong>WebGL 2 is required to explore the city.</strong>
{:else if !s.active}<strong>{s.failed?'Map unavailable':'Loading city…'}</strong>
{:else}<span aria-hidden="true"></span>{/if}
<section>
  <button aria-label="Face north" onclick={()=>city.north()}>N</button>
  <button aria-label="Zoom in" onclick={()=>city.zoom(.7)}>+</button>
  <button aria-label="Zoom out" onclick={()=>city.zoom(1.43)}>−</button>
</section>
<nav aria-label="Fly to">
  {#each places as place,i}
    <button aria-pressed={i===selected} onclick={()=>{selected=i;city.visit(i)}}>{place[0]}</button>
  {/each}
</nav>
<footer><div>Drag to orbit · Right-drag to pan · Scroll to zoom</div>
<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></footer>
<style>
:global(body){font:14px Arial,sans-serif;background:#dae5eb;color:white;overflow:hidden}
canvas{width:100vw;height:100dvh;display:block}
header,aside,nav,section,strong{position:fixed;background:#11232bf5;box-shadow:0 6px 24px #102e4330;border-radius:14px}
header{left:20px;top:20px;display:flex;align-items:center;gap:12px;padding:12px 19px;font-size:21px;letter-spacing:-.7px}
aside{right:20px;top:20px;font:12px monospace}
aside div{padding:0 15px 12px;line-height:1.75;color:#c5d5db}
i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#76dbac;margin-right:8px}
.warn{background:#ff7240}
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
@media(max-width:720px){header{font-size:16px;left:8px;top:8px;padding:7px;gap:5px}aside{right:8px;top:8px}footer div{display:none}footer{font-size:10px;text-align:center}nav{bottom:35px}button{padding:13px 10px}section{right:8px}}
</style>
