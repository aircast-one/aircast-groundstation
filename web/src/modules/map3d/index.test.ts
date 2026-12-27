import { expect, it } from 'vitest';
import { parseJson } from '@/bridge/Json';
import { mapClickActions } from '@/ui/MapClickMenu';
import { module } from '.';

it('only looking here in 3D also brings up the 3D map', () => {
  const actions = mapClickActions(
    parseJson('{"actions":[{"id":"Look3d","path":"map3d.look","label":"Look here in 3D","confirm":false},{"id":"GoTo","path":"vehicle.guidedModeGotoLocation","label":"Go to location"}]}'),
  );
  expect(actions.map((it) => it.id === module.mapView?.action)).toEqual([true, false]);
});
