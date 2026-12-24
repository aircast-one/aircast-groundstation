import SwiftUI

private let LANE_HEIGHT: CGFloat = 112

struct Timeline: View {
    let parts: [TimelinePart]
    let active: Int?
    let onActive: (Int?) -> Void
    @State private var alertsOnly: Bool

    init(parts: [TimelinePart], active: Int?, onActive: @escaping (Int?) -> Void) {
        self.parts = parts
        self.active = active
        self.onActive = onActive
        _alertsOnly = State(initialValue: opensOnAlerts(parts))
    }

    var body: some View {
        if hasMoments(parts) {
            Picker("Show", selection: $alertsOnly) {
                Text("Alerts only").tag(true)
                Text("Everything").tag(false)
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
                PartRows(part: part, alertsOnly: alertsOnly, active: active, onActive: onActive)
            }
        }
    }
}

private struct PartRows: View {
    let part: TimelinePart
    let alertsOnly: Bool
    let active: Int?
    let onActive: (Int?) -> Void
    @Environment(\.theme) private var theme

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if !part.title.isEmpty {
                PlanFlowRow(spacing: 12, lineSpacing: 8) {
                    Text(part.title.uppercased()).font(.labelMedium).foregroundStyle(theme.colors.onSurfaceVariant)
                    if !part.span.isEmpty {
                        Text(part.span).font(deviceMono(.labelSmall)).foregroundStyle(theme.colors.onSurfaceVariant)
                    }
                }
                .padding(EdgeInsets(top: 8, leading: 8, bottom: 4, trailing: 8))
            }
            ForEach(part.videos, id: \.camera) { VideoLinks(video: $0) }
            ForEach(part.moments.filter { !alertsOnly || !$0.minor }, id: \.index) { moment in
                MomentRow(moment: moment, active: active == moment.index, onActive: onActive)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .rowPadding(horizontal: 8)
    }
}

private struct MomentRow: View {
    let moment: PageMoment
    let active: Bool
    let onActive: (Int?) -> Void
    @Environment(\.theme) private var theme

    var body: some View {
        Button { onActive(active ? nil : moment.index) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(moment.at).font(deviceMono(.bodySmall)).foregroundStyle(theme.colors.onSurfaceVariant).frame(width: 64, alignment: .leading)
                VStack(alignment: .leading, spacing: 2) {
                    Text(moment.text).font(.bodyMedium).foregroundStyle(deviceLevelTextColor(moment.level, theme))
                    if !moment.note.isEmpty || !moment.badge.isEmpty {
                        HStack(spacing: 12) {
                            if !moment.note.isEmpty {
                                Text(moment.note).font(deviceMono(.labelSmall)).foregroundStyle(theme.colors.onSurfaceVariant)
                            }
                            if !moment.badge.isEmpty {
                                Text(moment.badge)
                                    .font(.labelSmall)
                                    .foregroundStyle(theme.colors.onSurfaceVariant)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 2)
                                    .overlay(Capsule().stroke(theme.colors.outlineVariant))
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(active ? theme.colors.surfaceContainerHighest : .clear, in: RoundedRectangle(cornerRadius: Corner.extraSmall))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

private struct VideoLinks: View {
    let video: PageVideo
    @Environment(\.LocalDeviceOrigin) private var origin

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LinkButton(href: resolveDeviceUrl(origin, video.url), text: "Video · \(video.camera)", look: .Outlined, icon: .download)
            if video.share { VideoShare(video: video) }
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
    }
}

private struct VideoShare: View {
    let video: PageVideo
    @Environment(\.theme) private var theme
    @Environment(\.LocalChangeNotice) private var notice
    @QgcPath private var json: JSON?
    @State private var asking = false
    @State private var showingQr = false

    init(video: PageVideo) {
        self.video = video
        _json = QgcPath(renderPath(video))
    }

    var body: some View {
        let render = parseRender(json)
        let label = "Share version · \(video.camera)"
        VStack(alignment: .leading, spacing: 4) {
            if render.canStart {
                Button(label) { asking = true }.buttonStyle(.bordered)
            }
            if !render.progress.isEmpty {
                Text(render.progress).font(.bodySmall).foregroundStyle(theme.colors.onSurfaceVariant)
            }
            if !render.error.isEmpty {
                Text(render.error).font(.bodySmall).foregroundStyle(theme.colors.error)
            }
            if !render.url.isEmpty {
                PlanFlowRow(spacing: 4, lineSpacing: 4) {
                    Button { showingQr = true } label: { Image(.qrCode2).frame(width: Metrics.iconButton, height: Metrics.iconButton).contentShape(Rectangle()) }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Show the share link as a QR code")
                    LinkButton(href: render.url, text: "Open the share version", look: .Text, external: true)
                    Button("Copy link") { copyToClipboard(render.url, notice) }.buttonStyle(.text)
                }
                Text(render.expiry).font(.labelSmall).foregroundStyle(theme.colors.onSurfaceVariant)
            }
        }
        .sheet(isPresented: $showingQr) { QrDialog(title: "Share version", text: render.url) { showingQr = false } }
        .deviceConfirm(ActionConfirm(title: label, text: shareText(video), confirm: "Send"), isPresented: $asking) {
            let video = video
            Task { _ = await requestRender(video) }
        }
    }
}

@Observable private final class LanePlot {
    var zoom: Zoom?
    var cursor: Double?
    var brush: Zoom?

    init() {}

    func down(_ at: Double) {
        brush = Zoom(from: at, to: at)
        cursor = at
    }

    func move(_ at: Double) {
        brush?.to = at
    }

    func up() {
        if let brush, abs(brush.to - brush.from) >= MIN_BRUSH { zoom = composeZoom(zoom, brush.from, brush.to) }
        brush = nil
    }
}

private struct ChartRequest: Equatable {
    let lanes: JSON
    let zoom: Zoom?
}

struct Lanes: View {
    let ext: String
    let lanes: JSON
    let active: Int?
    @Environment(\.theme) private var theme
    @Environment(\.LocalNativeList) private var nativeList
    @State private var plot = LanePlot()
    @State private var chart: LanesChart?
    @State private var chosen: [String]?

    init(ext: String, lanes: JSON, active: Int?) {
        self.ext = ext
        self.lanes = lanes
        self.active = active
        _chosen = State(initialValue: storedLanes(ext))
    }

    private func pick(_ keys: [String]) {
        storeLanes(ext, keys)
        chosen = keys
    }

    var body: some View {
        Group {
            if let drawn = chart { lanesView(drawn) }
        }
        .task(id: ChartRequest(lanes: lanes, zoom: plot.zoom)) {
            let loaded = await lanesChart(lanes, plot.zoom)
            if !Task.isCancelled { chart = loaded }
        }
    }

    private func lanesView(_ drawn: LanesChart) -> some View {
        let keys = laneKeys(chosen, drawn.lanes.filter(\.shown).map(\.key))
        let shown = drawn.lanes.filter { keys.contains($0.key) }
        return VStack(alignment: .leading, spacing: 0) {
            if !nativeList { Divider().overlay(theme.colors.outlineVariant) }
            DeviceButtonRow {
                ForEach(drawn.lanes, id: \.key) { lane in
                    LaneChip(lane: lane, selected: keys.contains(lane.key)) { pick(toggled(keys, lane.key)) }
                }
            }
            if !drawn.spans.isEmpty || plot.zoom != nil {
                DeviceButtonRow {
                    ForEach(drawn.spans, id: \.label) { span in
                        DeviceChip(label: span.label, selected: plot.zoom == Zoom(from: span.from, to: span.to)) { plot.zoom = Zoom(from: span.from, to: span.to) }
                    }
                    if plot.zoom != nil {
                        Button("Show all") { plot.zoom = nil }.buttonStyle(.text)
                    }
                }
            }
            ForEach(Array(shown.enumerated()), id: \.element.key) { index, lane in
                LaneChart(lane: lane, plot: plot, active: active, last: index == shown.count - 1)
            }
            Text("Tap a lane to read every lane at that moment. Drag across one to zoom them all. Dashed lines are the moments listed above.")
            .font(.bodySmall)
            .foregroundStyle(theme.colors.onSurfaceVariant)
            .padding(.top, 12)
            .rowPadding(horizontal: 16)
        }
        .padding(.vertical, 8)
    }
}

private struct LaneChip: View {
    let lane: ChartLane
    let selected: Bool
    let onClick: () -> Void
    @Environment(\.theme) private var theme

    var body: some View {
        Button(action: onClick) {
            HStack(spacing: 6) {
                if selected { Image(.check) }
                Text(lane.short.ifEmpty(lane.label)).font(.labelLarge)
                if !lane.peak.isEmpty {
                    Text(lane.peak).font(deviceMono(.labelSmall)).foregroundStyle(theme.aircast.warning)
                }
            }
            .padding(.horizontal, 12)
            .frame(height: 32)
            .foregroundStyle(selected ? theme.colors.onSecondaryContainer : theme.colors.onSurfaceVariant)
            .background(selected ? theme.colors.secondaryContainer : .clear, in: RoundedRectangle(cornerRadius: Corner.small))
            .overlay(RoundedRectangle(cornerRadius: Corner.small).stroke(selected ? .clear : theme.colors.outline))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

private func fractionIn(_ x: CGFloat, _ width: CGFloat) -> Double { width > 0 ? Double(min(max(x / width, 0), 1)) : 0 }

private func markerColor(_ level: Int, _ theme: Theme) -> Color {
    level == DeviceLevel.Neutral ? theme.colors.onSurfaceVariant : deviceLevelColor(level, theme)
}

private struct LaneChart: View {
    let lane: ChartLane
    let plot: LanePlot
    let active: Int?
    let last: Bool
    @Environment(\.theme) private var theme

    var body: some View {
        let sample = plot.cursor.flatMap { sampleAt(lane.readings.count, $0) }
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Text(lane.label.uppercased()).font(.labelSmall).foregroundStyle(theme.colors.onSurfaceVariant).frame(maxWidth: .infinity, alignment: .leading)
                if let sample { Text(lane.readings[sample.index]).font(deviceMono(.labelSmall)) }
            }
            GeometryReader { box in
                ZStack(alignment: .topTrailing) {
                    canvas(sample)
                    ForEach(lane.grid, id: \.y) { line in
                        Text(line.label)
                            .font(deviceMono(.labelSmall))
                            .foregroundStyle(theme.colors.onSurfaceVariant)
                            .padding(.horizontal, 4)
                            .background(theme.colors.surface.opacity(0.8), in: RoundedRectangle(cornerRadius: Corner.extraSmall))
                            .offset(y: LANE_HEIGHT * (line.y / 100) - 8)
                    }
                }
                .contentShape(Rectangle())
                .onTapGesture { at in plot.cursor = fractionIn(at.x, box.size.width) }
                .gesture(
                    DragGesture(minimumDistance: 10)
                        .onChanged { drag in
                            if plot.brush == nil {
                                guard abs(drag.translation.width) > abs(drag.translation.height) else { return }
                                plot.down(fractionIn(drag.startLocation.x, box.size.width))
                            }
                            plot.move(fractionIn(drag.location.x, box.size.width))
                        }
                        .onEnded { _ in plot.up() }
                )
            }
            .frame(height: LANE_HEIGHT)
            .padding(.top, 4)
            if last {
                HStack {
                    ForEach(Array(lane.ticks.enumerated()), id: \.offset) { at, tick in
                        if at > 0 { Spacer(minLength: 0) }
                        Text(tick.label).font(deviceMono(.labelSmall)).foregroundStyle(theme.colors.onSurfaceVariant)
                    }
                }
                .padding(.top, 2)
                if !lane.span.isEmpty {
                    Text(lane.span).font(.labelSmall).foregroundStyle(theme.colors.onSurfaceVariant)
                }
            }
        }
        .padding(.top, 16)
        .rowPadding(horizontal: 16)
    }

    private func canvas(_ sample: LaneSample?) -> some View {
        let ink = theme.colors.primary
        let rule = theme.colors.onSurface
        let inks = lane.markers.map { markerColor($0.level, theme) }
        let brush = plot.brush
        return Canvas { context, size in
            let across = size.width / 100
            let down = size.height / 100
            lane.grid.forEach { line in
                var path = Path()
                path.move(to: CGPoint(x: 0, y: line.y * down))
                path.addLine(to: CGPoint(x: size.width, y: line.y * down))
                context.stroke(path, with: .color(rule.opacity(0.12)), lineWidth: 1)
            }
            zip(lane.markers, inks).forEach { marker, color in
                let picked = marker.index == active
                var path = Path()
                path.move(to: CGPoint(x: marker.x * across, y: 0))
                path.addLine(to: CGPoint(x: marker.x * across, y: size.height))
                context.stroke(path, with: .color(color.opacity(picked ? 1 : 0.7)), style: StrokeStyle(lineWidth: 1, dash: picked ? [] : [2, 2]))
            }
            lane.lines.forEach { run in
                guard let first = run.first else { return }
                var path = Path()
                path.move(to: CGPoint(x: first.x * across, y: first.y * down))
                run.dropFirst().forEach { path.addLine(to: CGPoint(x: $0.x * across, y: $0.y * down)) }
                context.stroke(path, with: .color(ink), lineWidth: 1.5)
            }
            if let brush {
                let left = CGFloat(min(brush.from, brush.to)) * size.width
                context.fill(Path(CGRect(x: left, y: 0, width: CGFloat(abs(brush.to - brush.from)) * size.width, height: size.height)), with: .color(ink.opacity(0.15)))
            }
            if let sample {
                var path = Path()
                path.move(to: CGPoint(x: sample.x * across, y: 0))
                path.addLine(to: CGPoint(x: sample.x * across, y: size.height))
                context.stroke(path, with: .color(rule.opacity(0.4)), lineWidth: 1)
            }
        }
        .accessibilityLabel("\(lane.label) over time")
    }
}
