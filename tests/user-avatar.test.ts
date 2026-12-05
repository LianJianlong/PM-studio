import {test} from 'node:test';
import assert from 'node:assert/strict';
import {avatarPresets,userAvatar} from '../shared/user-avatar';
test('avatar accepts defaults and presets, rejects remote or executable content',()=>{
 assert.equal(userAvatar.parse(null),null);
 for(const preset of avatarPresets)assert.equal(userAvatar.parse(preset),preset);
 for(const invalid of ['https://example.com/avatar.png','data:image/svg+xml;base64,PHN2Zz4=','<img onerror=alert(1)>','data:image/png;base64,AAAA','x'.repeat(180001)])assert.equal(userAvatar.safeParse(invalid).success,false);
 assert.equal(userAvatar.safeParse('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6MrEAAAAASUVORK5CYII=').success,true);
});
