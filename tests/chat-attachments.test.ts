import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { attachmentSummary, MAX_ATTACHMENT_SIZE } from '../src/lib/chat/attachments';
import { cleanFileName, prepareAttachment, prepareAttachments } from '../src/lib/chat-attachments';

const pdf = Buffer.from('%PDF-1.7\n…');
const refusedWith = (status: number) => (error: any) => error.status === status;

test('a document is accepted when its content matches its name', async () => {
  const { type, extension, name } = await prepareAttachment(pdf, 'Plan żywienia.PDF');
  assert.deepEqual([type, extension, name], ['application/pdf', 'pdf', 'Plan żywienia.PDF']);
  assert.equal((await prepareAttachment(Buffer.from('a;b\n1;2'), 'dane.csv')).type, 'text/csv');
  assert.equal((await prepareAttachment(Buffer.from('\ufeffzażółć', 'utf16le'), 'notatka.txt')).type, 'text/plain');
});

test('other files and ones that pretend are refused', async () => {
  await assert.rejects(prepareAttachment(Buffer.from('<svg onload="x"/>'), 'x.svg'), refusedWith(415));
  await assert.rejects(prepareAttachment(Buffer.from('<script>'), 'x.html'), refusedWith(415));
  await assert.rejects(prepareAttachment(Buffer.from('MZ\x00\x00 program'), 'faktura.pdf'), refusedWith(415));
  await assert.rejects(prepareAttachment(Buffer.from('MZ\x00\x00 program'), 'faktura.txt'), refusedWith(415));
  await assert.rejects(prepareAttachment(pdf, 'constructor'), refusedWith(415));
  await assert.rejects(prepareAttachment(pdf, 'x.constructor'), refusedWith(415));
  await assert.rejects(prepareAttachment(Buffer.alloc(0), 'pusty.txt'), refusedWith(400));
});

test('10 MB is still fine, a byte more is not; at most five files', async () => {
  const file = (size: number) => new File([Buffer.alloc(size, 'a')], 'x.txt');
  assert.equal((await prepareAttachments([file(MAX_ATTACHMENT_SIZE)])).length, 1);
  await assert.rejects(prepareAttachments([file(MAX_ATTACHMENT_SIZE + 1)]), refusedWith(413));
  await assert.rejects(prepareAttachments(Array.from({ length: 6 }, () => file(1))), refusedWith(400));
});

test('a photo is recognised by its bytes and loses its hidden data', async () => {
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } })
    .withExif({ IFD0: { Make: 'Telefon' } })
    .jpeg()
    .toBuffer();
  const { content, type, extension } = await prepareAttachment(photo, 'photo.pdf');
  assert.deepEqual([type, extension], ['image/jpeg', 'jpg']);
  assert.ok((await sharp(photo).metadata()).exif);
  assert.equal((await sharp(content).metadata()).exif, undefined);
});

test('names carry no folders or tricks and stay readable', () => {
  assert.equal(cleanFileName('../../etc/pass\u202ewd.txt'), 'passwd.txt');
  assert.equal(cleanFileName('C:\\Dokumenty\\plan.docx'), 'plan.docx');
  assert.equal(cleanFileName(''), 'plik');
  const long = cleanFileName(`${'a'.repeat(300)}.xlsx`);
  assert.ok(long.length <= 120 && long.endsWith('….xlsx'));
});

test('a message without text is described by its files', () => {
  const photo = { name: 'photo.jpg', type: 'image/jpeg' };
  assert.equal(attachmentSummary([photo]), '📷 Zdjęcie');
  assert.equal(attachmentSummary([photo, { name: 'plan.pdf', type: 'application/pdf' }]), '📎 plan.pdf');
  assert.equal(attachmentSummary([]), '');
});
