/** The invitation's page: its maker, and what a buyer sees after paying (kit/flow.js). */
import { runCard } from '../kit/flow.js';
import * as copy from './copy.js';
import { createWizard } from './wizard.js';
import { createPreview } from './preview.js';
import { createReady } from './ready.js';
import { createEdit } from './edit.js';
import { fetchEarly } from './wizard/late.js';

runCard({
  id: 'wedding',
  title: 'Create a wedding invitation',
  what: 'invitation',
  copy,
  createWizard,
  screens: { createPreview, createReady, createEdit },
});
fetchEarly();
