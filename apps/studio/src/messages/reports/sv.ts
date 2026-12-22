import { catalogue } from '@saerskriven/i18n';
import { reportMessages } from './contract.js';

export const reportsSv = catalogue(reportMessages)('sv')({
  region: 'Filrapporter',
  converted: 'Konverterades vid öppningen:',
  opened: 'Visas inte i studion:',
  'opened-read-only':
    'En {format}-fil öppnas som en ny modell. Saerskriven skriver inte {format}, så Spara skapar en Saerskriven-fil. Den öppnade filen lämnas som den är.',
  saved: 'Behålls inte av den här sparningen:',
  'convert-region': 'Erbjudande om konvertering',
  'convert-offer':
    'En {format}-fil kan inte behålla allt som en Saerskriven-modell rymmer, så studion utelämnar detta medan filen är öppen: {features}.',
  'convert-offer-save':
    'Konvertera gör den till en Saerskriven-modell och frågar var den ska sparas, bredvid den här filen, som lämnas som den är.',
  'dismiss-convert': 'Dölj erbjudandet om konvertering',
  'dismiss-report': 'Dölj rapporten',
  'dismiss-export': 'Dölj exportrapporten',
  'write-refused': 'Saerskriven kunde inte skriva exporten.',
  'compiler-unavailable': 'Saerskriven kunde inte läsa in PDF-kompilatorn.',
  'rasterizer-unavailable': 'Saerskriven kunde inte läsa in SVG-rastreraren.',
  'asset-answered': '{url} svarade {status}.',
  'face-missing':
    'Den här versionen av studion saknar {face}, som texten sätts i.',
  'compile-refused': 'Saerskriven kunde inte kompilera PDF-filen.',
  'no-pdf': 'Typst-kompilatorn gav ingen PDF.',
  'draw-refused': 'Saerskriven kunde inte rita PNG-bilden.',
  unplaced:
    'En flödesände anger ett objekt som arbetsytan inte ritar som en ruta, så flödet finns inte med i ritningen.',
  'unplaced-source': 'Källan för flöde {flow} anger {element}.',
  'unplaced-target': 'Målet för flöde {flow} anger {element}.',
  undrawn: {
    one: 'De medföljande typsnitten kan inte rita {count} tecken, som visas som en tom ruta: {characters}',
    other:
      'De medföljande typsnitten kan inte rita {count} tecken, som visas som tomma rutor: {characters}',
  },
  'svg-file': 'SVG-bild',
  'png-file': 'PNG-bild',
  'markdown-file': 'Markdown-dokument',
  'typst-file': 'Typst-dokument',
  'pdf-file': 'PDF-dokument',
});
