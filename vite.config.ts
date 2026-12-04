import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {presentationPlugins} from './build/presentationPlugin';
import {legacyPresentationPatches} from './build/legacyPresentationPatch';
const presentation=presentationPlugins(legacyPresentationPatches);
export default defineConfig({plugins:[presentation.vite,react(),tailwindcss()],optimizeDeps:{esbuildOptions:{plugins:[presentation.esbuild]}}});
