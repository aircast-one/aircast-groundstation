import { useQgcPath } from '@/bridge/QgcState';
import { Module } from '../Module';
import { OsmFilePicker } from './OsmFilePicker';
import { VIEWER3D_VIEW, Viewer3DPane, viewer3dEnabled } from './Viewer3D';

export const module = Module({
  name: 'viewer3d',
  pages: [{ page: '3D Viewer', after: 'Plan View', title: '3D viewer', group: 'Control', icon: 'ic_explore', inline: false }],
  sections: new Map([['viewer3DSettings', OsmFilePicker]]),
  view3d: { useEnabled: () => viewer3dEnabled(useQgcPath(VIEWER3D_VIEW)), Pane: Viewer3DPane },
});
