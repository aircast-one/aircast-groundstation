import SwiftUI

let helloModule = AppModule(name: "hello", banner: { AnyView(HelloBanner()) })

private struct HelloBanner: View {
    @QgcPath("view.hello") private var view

    var body: some View {
        if let text = view?["text"].string { Text(text) }
    }
}
