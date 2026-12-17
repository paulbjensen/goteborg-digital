import {defineConfig,loadEnv} from 'vite'
import {svelte} from '@sveltejs/vite-plugin-svelte'
import {twin} from './server/twin'
export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'TRAFIKLAB_')
  return {plugins:[svelte(),twin(env.TRAFIKLAB_API_KEY)]}
})
