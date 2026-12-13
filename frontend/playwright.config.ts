import { defineConfig } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const baseURL='http://127.0.0.1:3521';
// Isolate this server from configured accounts, backend services and credentials.
const localKey=process.env.MAILFLOW_UI_TEST_KEY ||= randomUUID();
export default defineConfig({
  testDir:'./tests',
  outputDir:'.next/ui-tests',
  workers:1,
  timeout:60000,
  use:{baseURL,actionTimeout:7000,channel:process.env.TEST_BROWSER || (process.platform==='win32'?'msedge':'chromium')},
  webServer:{
    command:'npm run start -- --hostname 127.0.0.1 --port 3521',
    url:baseURL,
    reuseExistingServer:false,
    env:{NEXTAUTH_URL:baseURL,NEXTAUTH_SECRET:localKey,MAILFLOW_API_SECRET:'local-ui-tests-only',
      GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:'',BACKEND_URL:'http://127.0.0.1:3522'},
  },
});
