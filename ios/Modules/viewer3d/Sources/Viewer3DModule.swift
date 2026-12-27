import SwiftUI

func viewer3dEnabled(_ view: JSON?) -> Bool? {
    guard let view, view.has("enabled") else { return nil }
    return view["enabled"].bool
}

let viewer3dModule = AppModule(
    name: "viewer3d",
    pages: [ModulePage(page: "3D Viewer", after: "Maps", title: "3D viewer", look: PageLook(group: .Control, icon: .explore))],
    sections: ["viewer3DSettings": { onWrite, heading in AnyView(OsmFilePicker(onWrite: onWrite, heading: heading)) }],
    view3d: View3d(path: VIEWER3D_VIEW, enabled: viewer3dEnabled) { AnyView(Viewer3DPane()) }
)
