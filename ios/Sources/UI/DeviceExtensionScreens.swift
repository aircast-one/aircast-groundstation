import SwiftUI

private struct PagePlace {
    let ext: String
    let path: String
    let opened: String
}

private func extensionId(_ href: String) -> String { extensionPath(devicePath(href).path)?.id ?? "" }

private let NOT_INSTALLED = DeviceBadge(level: DeviceLevel.Neutral, text: "This extension is not installed on this device.")

private let NOTHING_SHOWN = "This extension shows nothing here right now."

private func notRunning(_ name: String) -> DeviceBadge { DeviceBadge(level: DeviceLevel.Warn, text: "\(name) is not running.") }

struct ExtensionMenuScreen: View {
    let props: DeviceScreenProps
    @DeviceView private var reading: DeviceReading

    init(props: DeviceScreenProps) {
        self.props = props
        _reading = DeviceView("extensionpage?id=\(uriComponent(extensionId(props.href)))")
    }

    var body: some View {
        ExtensionPageForm(href: props.href, view: deviceView(reading, parseExtensionPage)) { view in
            DeviceNotice(notice: notRunning(view.name))
            Button("Open the extension →") { props.onOpen(view.settings) }
        }
    }
}

struct ExtensionSettingsScreen: View {
    let props: DeviceScreenProps
    @DeviceView private var reading: DeviceReading

    init(props: DeviceScreenProps) {
        self.props = props
        _reading = DeviceView("extension?id=\(uriComponent(extensionId(props.href)))")
    }

    var body: some View {
        ExtensionPageForm(href: props.href, view: deviceView(reading, parseExtensionPage)) { view in
            DeviceNotice(notice: notRunning(view.name))
            ActionButton(
                label: "Start",
                request: DeviceRequest(method: .POST, path: "/api/v1/extensions/\(uriComponent(view.id))/start"),
                success: "\(view.name) started."
            )
        }
    }
}

private struct ExtensionPageForm<Away: View>: View {
    let href: String
    let view: ExtensionPageView?
    @ViewBuilder let away: (ExtensionPageView) -> Away
    @Environment(\.LocalDeviceScroll) private var scroll

    var body: some View {
        NativeForm {
            if let view {
                if !view.installed {
                    Section { DeviceNotice(notice: NOT_INSTALLED) }
                } else if let page = view.page {
                    if !page.status.text.isEmpty { Section { DeviceBadgeText(badge: page.status) } }
                    let place = PagePlace(ext: view.id, path: devicePath(href).path, opened: openedSection(href))
                    if page.sections.isEmpty { Section { DeviceText(text: NOTHING_SHOWN) } }
                    ForEach(Array(page.sections.enumerated()), id: \.offset) { _, section in
                        PageSectionView(section: section, place: place)
                    }
                } else {
                    Section { away(view) }
                }
            } else {
                FootNote(text: DEVICE_WAITING)
            }
        }
        .task(id: view?.page != nil) { @MainActor in
            let section = openedSection(href)
            guard view?.page != nil, !section.isEmpty else { return }
            try? await Task.sleep(for: .milliseconds(100))
            withAnimation { scroll?.scrollTo(section, anchor: .top) }
        }
    }
}

private struct PageSectionView: View {
    let section: PageSection
    let place: PagePlace

    var body: some View {
        if section.title.isEmpty {
            Section { PageBlocks(blocks: section.blocks, place: place) }
        } else {
            DeviceSection(title: section.title) { PageBlocks(blocks: section.blocks, place: place) }
        }
    }
}

private struct PageBlocks: View {
    let blocks: [PageBlock]
    let place: PagePlace
    @State private var active: Int?

    var body: some View {
        ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
            BlockView(block: block, place: place, active: active, onActive: { active = $0 })
        }
    }
}

private struct BlockView: View {
    let block: PageBlock
    let place: PagePlace
    let active: Int?
    let onActive: (Int?) -> Void
    @Environment(\.LocalDeviceOrigin) private var origin

    var body: some View {
        switch block {
        case .text(let text): DeviceText(text: text)
        case .alert(let notice): DeviceNotice(notice: notice)
        case .row(let row): BlockRowView(row: row)
        case .details(let details):
            ForEach(Array(details.enumerated()), id: \.offset) { _, detail in DeviceFact(label: detail.label, value: detail.value) }
        case .chart(let chart): DeviceChart(chart: chart)
        case .list(let empty, let items):
            if items.isEmpty {
                DeviceText(text: empty)
            } else {
                ForEach(Array(items.enumerated()), id: \.offset) { _, item in PageItemRow(item: item) }
            }
        case .form(let form): PageFormView(form: form)
        case .address(let path): CopyRow(label: "Address", text: resolveDeviceUrl(origin, path))
        case .timeline(let parts): Timeline(parts: parts, active: active, onActive: onActive)
        case .lanes(let lanes): Lanes(ext: place.ext, lanes: lanes, active: active)
        case .links(let links): PageLinks(links: links, place: place)
        case .folded(let folded): FoldedView(block: folded, place: place, anchor: folded.key.isEmpty ? folded.title : entryAnchor(folded.key))
        }
    }
}

private struct FoldedView: View {
    let block: FoldedBlock
    let place: PagePlace
    let anchor: String

    var body: some View {
        PartDisclosure(part: SetupPart(title: block.title, summary: block.text, badge: block.badge, open: block.open), section: anchor, opened: place.opened) {
            if let toggle = block.toggle {
                DeviceSwitchRow(
                    title: toggle.label,
                    checked: toggle.on,
                    on: formRequest(toggle.start),
                    off: formRequest(toggle.stop),
                    success: toggle.start.success,
                    offSuccess: toggle.stop.success
                )
            }
            PageBlocks(blocks: block.blocks, place: place)
        }
    }
}

private struct BlockRowView: View {
    let row: BlockRow

    var body: some View {
        HStack(spacing: Space.s3) {
            VStack(alignment: .leading, spacing: 2) {
                Text(row.title)
                if !row.text.isEmpty { Text(row.text).font(.subheadline).foregroundStyle(Color.secondary) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let badge = row.badge { DeviceBadgeText(badge: badge) }
            if let signal = row.signal { Text("\(Int(signal.rounded()))%") }
        }
    }
}

private struct PageItemRow: View {
    let item: PageItem

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            HStack(alignment: .firstTextBaseline, spacing: Space.s3) {
                Text(item.title).frame(maxWidth: .infinity, alignment: .leading)
                if !item.when.isEmpty { Text(item.when).font(.subheadline) }
                ForEach(item.badges, id: \.self) { DeviceBadgeText(badge: $0) }
            }
            ForEach(Array(item.lines.enumerated()), id: \.offset) { _, line in
                Text(line).font(.subheadline).foregroundStyle(Color.secondary).textSelection(.enabled)
            }
            ForEach(item.actions, id: \.label) { PageFormView(form: $0) }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(item.title)
    }
}

private struct PageLinks: View {
    let links: [BlockLink]
    let place: PagePlace
    @Environment(\.LocalChangeNotice) private var notice
    @Environment(\.LocalDeviceOrigin) private var origin

    var body: some View {
        DeviceButtonRow {
            ForEach(links, id: \.label) { link in
                if link.copy.isEmpty {
                    LinkButton(href: resolveDeviceUrl(origin, link.path), text: link.label, look: .Outlined)
                } else {
                    Button { copyToClipboard(entryLink(resolveDeviceUrl(origin, "/fly/"), place.path, link.copy), notice, "Link copied — it opens straight here.") } label: {
                        HStack(spacing: 8) {
                            Image(.link)
                            Text(link.label)
                        }
                    }
                    .buttonStyle(.text)
                }
            }
        }
    }
}

private struct PageFormView: View {
    let form: PageForm

    var body: some View {
        if !form.fields.isEmpty {
            FieldsForm(form: form)
        } else if form.danger {
            DeviceDestructiveButton(
                label: form.label,
                request: formRequest(form),
                success: form.success,
                confirm: formConfirm(form) ?? ActionConfirm(title: form.label, text: "", confirm: form.label)
            )
        } else {
            ActionButton(label: form.label, request: formRequest(form), success: form.success, confirm: formConfirm(form))
        }
    }
}

private struct FieldsForm: View {
    let form: PageForm
    @Environment(\.LocalChangeNotice) private var notice
    @State private var values: [String: String] = [:]
    @State private var files: [String: URL] = [:]
    @State private var busy = false
    @State private var asking = false
    @State private var refusal: DeviceRefusal?

    private func send() {
        busy = true
        refusal = nil
        let form = form, notice = notice, files = files, parts = formParts(form, values)
        Task { @MainActor in
            let sent = files.map { DevicePart(name: $0.key, file: $0.value) } + parts.filter { !$0.value.trimmed.isEmpty }.map { DevicePart(name: $0.key, value: $0.value) }
            let refused = uploads(form) ? await deviceUpload(form.method, form.path, sent).refusal : await deviceCall(form.method, form.path, deviceBody(parts))
            busy = false
            refusal = refused
            guard refused == nil else { return }
            if !form.success.isEmpty { notice.show(form.success, nil) }
            self.values = [:]
            self.files = [:]
        }
    }

    private func submit() {
        if let missing = missingField(form, values, files) {
            refusal = DeviceRefusal(message: missing.type == "file" ? "Choose a file." : "Fill this in.", field: missing.name)
        } else if form.confirm.isEmpty {
            send()
        } else {
            asking = true
        }
    }

    private var elsewhere: DeviceRefusal? {
        refusal.flatMap { refused in form.fields.contains { $0.name == refused.field && !["select", "checkbox"].contains($0.type) } ? nil : refused }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(form.fields, id: \.name) { field in
                PageFieldInput(
                    field: field,
                    value: values[field.name] ?? field.value,
                    file: files[field.name],
                    refusal: refusal?.field == field.name ? refusal?.message : nil,
                    onValue: { values[field.name] = $0 },
                    onFile: { files[field.name] = $0 }
                )
            }
            if !form.note.isEmpty { Text(form.note).font(.subheadline) }
            if let elsewhere { DeviceRefusalText(refusal: elsewhere, field: elsewhere.field) }
            Button(busy && uploads(form) ? "Uploading…" : form.label, action: submit)
                .buttonStyle(.bordered)
                .disabled(busy)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .deviceConfirm(formConfirm(form), isPresented: $asking) { send() }
    }
}

private struct PageFieldInput: View {
    let field: PageField
    let value: String
    let file: URL?
    let refusal: String?
    let onValue: (String) -> Void
    let onFile: (URL?) -> Void
    @State private var picking = false

    var body: some View {
        let supporting = refusal ?? field.hint
        switch field.type {
        case "checkbox":
            Toggle(field.label, isOn: Binding(get: { !value.isEmpty }, set: { onValue($0 ? "1" : "") }))
        case "select":
            DeviceSelect(label: field.label, value: value, options: field.options, onPick: onValue)
        case "file":
            VStack(alignment: .leading, spacing: Space.s2) {
                Text(field.label)
                Button(file?.lastPathComponent ?? "Choose a file") { picking = true }
                    .buttonStyle(.bordered)
                    .accessibilityLabel(field.label)
                if let refusal {
                    DeviceRefusalText(refusal: DeviceRefusal(message: refusal, field: ""))
                } else if !field.hint.isEmpty {
                    Text(field.hint).font(.subheadline).foregroundStyle(Color.secondary)
                }
            }
            .deviceFilePicker($picking, onPick: onFile)
        case "password":
            SecretField(label: field.label, value: value, onValueChange: onValue, placeholder: field.placeholder, isError: refusal != nil, supportingText: supporting)
        default:
            DeviceTextField(
                label: field.label,
                value: value,
                onValueChange: onValue,
                placeholder: field.placeholder,
                isError: refusal != nil,
                supporting: supporting,
                keyboard: field.type == "number" ? .number : .uri
            )
        }
    }
}

struct CameraExtensionSections: View {
    let camera: String
    let extensions: [CameraExtension]
    let opened: String
    let onOpen: (String) -> Void

    var body: some View {
        ForEach(extensions, id: \.id) { ext in
            Section {
                if ext.running {
                    ForEach(Array(ext.blocks.enumerated()), id: \.offset) { _, block in
                        FoldedView(block: block, place: PagePlace(ext: ext.id, path: cameraSectionHref(camera, ""), opened: opened), anchor: cameraAnchor(ext.id, block.key))
                    }
                } else {
                    PartDisclosure(part: SetupPart(title: ext.name, summary: "Not running.", badge: nil, open: false), section: cameraAnchor(ext.id, ""), opened: opened) {
                        DeviceNotice(notice: notRunning(ext.name))
                        Button("Open the extension →") { onOpen(ext.href) }
                    }
                }
            }
        }
    }
}

struct ExtensionsScreen: View {
    let props: DeviceScreenProps
    @DeviceView("extensions") private var reading
    @Environment(\.LocalDeviceOrigin) private var origin

    var body: some View {
        NativeForm {
            if let extensions = deviceView(reading, parseExtensionList) {
                Section {
                    ForEach(extensions, id: \.id) { ext in
                        SetupRow(
                            title: ext.name,
                            status: ext.state,
                            state: ext.level == DeviceLevel.Blocked ? .NeedsAttention : .Neutral,
                            onClick: { props.onOpen("/extensions/\(uriComponent(ext.id))/settings") },
                            icon: .layers
                        )
                    }
                    LinkButton(href: resolveDeviceUrl(origin, "/extensions"), text: extensions.isEmpty ? "Get extensions" : "Manage extensions", external: true)
                }
            } else {
                FootNote(text: DEVICE_WAITING)
            }
        }
    }
}
