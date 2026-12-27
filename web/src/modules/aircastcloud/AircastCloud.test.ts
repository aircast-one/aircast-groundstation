import { describe, expect, it } from 'vitest';
import { parseJson } from '@/bridge/Json';
import { DEFAULT_ACCOUNT_SERVER, accountLine, accountState, adoptedApiBase, cloudApiBaseValid, cloudDeviceValid } from './AircastCloud';
import { LinkDraft, LinkEditing, LinkType, SerialFraming, draftError, editError, editWrites, linkEdit, linkIsEditable, linkRows, suggestedLinkName } from '@/ui/LinksScreen';

describe('AircastCloudTest', () => {
  it('fields validate like aircast cloud settings screen', () => {
    expect(cloudApiBaseValid('https://api.aircast.one')).toBe(true);
    expect(cloudApiBaseValid(' http://10.0.0.2:8080 ')).toBe(true);
    expect(cloudApiBaseValid('api.aircast.one')).toBe(false);
    expect(cloudApiBaseValid('https:///x')).toBe(false);
    expect(cloudDeviceValid('  ')).toBe(false);
  });

  it('a new cloud link starts on the Aircast account server, so sign-in works without a device setup', () => {
    expect(LinkDraft({ type: LinkType.AircastCloud, service: 'aircastcloud' }).apiBase).toBe(DEFAULT_ACCOUNT_SERVER);
    expect(cloudApiBaseValid(DEFAULT_ACCOUNT_SERVER)).toBe(true);
    expect(LinkDraft({ type: LinkType.AircastCloud, apiBase: 'https://api.dev.aircast.one' }).apiBase).toBe('https://api.dev.aircast.one');
  });

  it('the account line reads signed in, the status, or not signed in', () => {
    const signedIn = accountState(parseJson('{"kind":"object","signedIn":true,"signingIn":false,"status":"","userCode":"","verificationUrl":""}'))!;
    expect(accountLine(signedIn)).toBe('Signed in');
    expect(accountLine({ ...signedIn, signedIn: false })).toBe('Not signed in');
    expect(accountLine({ ...signedIn, signedIn: false, status: 'Approve code ABC in the browser to sign in.' })).toBe('Approve code ABC in the browser to sign in.');
    expect(accountState(parseJson('{"kind":"null"}'))).toBeNull();
  });

  it('a signed-in account lists its drones and fills in its own server', () => {
    const account = accountState(
      parseJson('{"kind":"object","signedIn":true,"signingIn":false,"status":"","userCode":"","verificationUrl":"","apiBase":"https://api.dev.aircast.one","drones":[{"id":"a-1","name":"Vampire 1","seen":"seen 1 min ago"}],"dronesStatus":""}'),
    )!;
    expect(account.drones).toEqual([{ id: 'a-1', name: 'Vampire 1', seen: 'seen 1 min ago' }]);
    expect(adoptedApiBase(DEFAULT_ACCOUNT_SERVER, account)).toBe('https://api.dev.aircast.one');
    expect(adoptedApiBase('', account)).toBe('https://api.dev.aircast.one');
    expect(adoptedApiBase('https://my.own.server', account)).toBeNull();
    expect(adoptedApiBase('https://api.dev.aircast.one', account)).toBeNull();
    expect(adoptedApiBase(DEFAULT_ACCOUNT_SERVER, { ...account, signedIn: false })).toBeNull();
  });

  it('a cloud link with a mistyped device is fixed in place, not deleted and added again', () => {
    const view = parseJson('{"configured":[{"index":1,"name":"Aircast cloud","statusLine":"Not connected","editing":"cloud","type":"aircastCloud","service":"aircastcloud","apiBase":"https://api.aircast.one","deviceId":"zzz"}]}');
    const [cloud] = linkRows(view);
    expect(cloud === undefined ? false : linkIsEditable(cloud)).toBe(true);
    const edit = cloud === undefined ? null : linkEdit(cloud);
    expect(edit?.cloud).toEqual({ service: 'aircastcloud', apiBase: 'https://api.aircast.one', deviceId: 'zzz' });
    expect(edit === null ? null : editError(LinkEditing.Cloud, { ...edit, cloud: { ...edit.cloud, deviceId: ' ' } }, '14550')).toBe('');
    expect(edit === null ? null : editError(LinkEditing.Cloud, { ...edit, cloud: { ...edit.cloud, deviceId: 'drone-1' } }, '14550')).toBeNull();
    expect(editWrites(LinkEditing.Cloud, 'Aircast cloud', '', 0, '', 0, true, false, SerialFraming(), '', { service: 'aircastcloud', apiBase: ' https://api.aircast.one ', deviceId: ' drone-1 ' })).toEqual([
      ['name', 'Aircast cloud'],
      ['autoConnect', true],
      ['highLatency', false],
      ['apiBase', 'https://api.aircast.one'],
      ['deviceId', 'drone-1'],
    ]);
  });

  it('a new cloud link is named for the account and needs a device', () => {
    const draft = LinkDraft({ type: LinkType.AircastCloud, service: 'aircastcloud' });
    expect(suggestedLinkName(draft, [], '14550')).toBe('Aircast cloud');
    expect(draftError(draft, '14550', [], false)).toBe('');
    expect(draftError({ ...draft, deviceId: 'drone-1' }, '14550', [], false)).toBeNull();
  });
});
