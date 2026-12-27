import SwiftUI

private let FLY_VIEW_SETTINGS = "settings.flyViewSettings"
private let RAIL_SLIDER_LENGTH: CGFloat = 140
private let RAIL_SLIDER_THICKNESS: CGFloat = 40
private let RAIL_SLIDER_SHORTEST: CGFloat = 64

private extension View {
    func railSlider(_ length: CGFloat) -> some View {
        frame(width: length)
            .rotationEffect(.degrees(-90))
            .frame(width: RAIL_SLIDER_THICKNESS, height: length)
    }
}

private struct RailSlot<Content: View>: View {
    @ViewBuilder let content: (CGFloat) -> Content

    var body: some View {
        GeometryReader { geometry in
            if geometry.size.height >= RAIL_SLIDER_SHORTEST { content(geometry.size.height) }
        }
        .frame(width: RAIL_SLIDER_THICKNESS)
        .frame(minHeight: 0, idealHeight: RAIL_SLIDER_LENGTH, maxHeight: RAIL_SLIDER_LENGTH)
    }
}

struct RcCameraChannels: Equatable {
    let tilt: Int
    let pan: Int
    let zoom: Int
    let light: Int
    let record: Int

    var any: Bool { [tilt, pan, zoom, light, record].contains { $0 > 0 } }
    var slides: Bool { [tilt, pan, zoom].contains { $0 > 0 } }
}

func rcCameraChannels(tilt: Int, pan: Int, zoom: Int, light: Int, record: Int) -> RcCameraChannels {
    RcCameraChannels(tilt: tilt, pan: pan == tilt ? 0 : pan, zoom: zoom, light: light, record: record)
}

func cameraRecording(recordChannel: Int, channelRecording: Bool, streamRecording: Bool) -> Bool {
    streamRecording || (recordChannel > 0 && channelRecording)
}

private func send(_ channel: Int, _ pwm: Int) { cameraRcControls.hold(channel, pwm) }

func cameraChannel(_ value: JSON) -> Int { value.int ?? 0 }

private func channelSetting(_ name: String) -> QgcValue { QgcValue(settingControl("\(FLY_VIEW_SETTINGS).\(name)")) }

@propertyWrapper
struct CameraChannels: DynamicProperty {
    @QgcValue private var tilt: JSON
    @QgcValue private var pan: JSON
    @QgcValue private var zoom: JSON
    @QgcValue private var light: JSON
    @QgcValue private var record: JSON

    init() {
        _tilt = channelSetting("gimbalTiltChannel")
        _pan = channelSetting("gimbalPanChannel")
        _zoom = channelSetting("cameraZoomChannel")
        _light = channelSetting("cameraLightChannel")
        _record = channelSetting("cameraRecordChannel")
    }

    var wrappedValue: RcCameraChannels {
        RcCameraChannels(tilt: cameraChannel(tilt), pan: cameraChannel(pan), zoom: cameraChannel(zoom), light: cameraChannel(light), record: cameraChannel(record))
    }
}

private struct PwmSlider: View {
    let label: String
    let channel: Int
    let pwm: Int
    let flat: Bool
    let onPwm: (Int) -> Void
    @State private var lastSent: Int64 = 0

    private var slider: some View {
        Slider(
            value: Binding(get: { Double(pwm) }, set: { raw in
                let next = Int(raw)
                onPwm(next)
                let now = uptimeMillis()
                if rcSendDue(now, lastSent, false) {
                    lastSent = now
                    send(channel, next)
                }
            }),
            in: Double(PWM_MIN)...Double(PWM_MAX),
            onEditingChanged: { editing in if !editing { send(channel, pwm) } }
        )
        .accessibilityLabel(label)
    }

    var body: some View {
        Group {
            if flat {
                FlatSliderRow(label: label) { slider }
            } else {
                VStack(spacing: 0) {
                    RailSlot { length in slider.railSlider(length) }
                    Text(label).font(.labelMedium)
                }
            }
        }
        .onChange(of: channel) { lastSent = 0 }
    }
}

private struct FlatSliderRow<Content: View>: View {
    let label: String
    @ViewBuilder let slider: () -> Content

    var body: some View {
        HStack(spacing: Space.s2) {
            Text(label).font(.labelLarge).monospacedDigit().frame(width: FLAT_LABEL_WIDTH, alignment: .leading)
            slider().tint(Color.white.opacity(GIMBAL_TRACK_ALPHA)).frame(width: FLAT_SLIDER_LENGTH)
        }
        .frame(height: RAIL_SLIDER_THICKNESS)
        .padding(.leading, Space.s2)
    }
}

private struct AimSlider: View {
    let label: String
    let degrees: Double
    let range: ClosedRange<Double>
    let onAim: (Double) -> Void
    @State private var dragging: Double?
    @State private var lastSent: Int64 = 0

    var body: some View {
        let shown = dragging ?? degrees.clamped(to: range)
        FlatSliderRow(label: "\(label) \(tiltReadoutText(shown))") {
            Slider(
                value: Binding(get: { shown }, set: { next in
                    dragging = next
                    let now = uptimeMillis()
                    if rcSendDue(now, lastSent, false) {
                        lastSent = now
                        onAim(next)
                    }
                }),
                in: range,
                onEditingChanged: { editing in
                    guard !editing else { return }
                    dragging.map(onAim)
                    dragging = nil
                }
            )
            .accessibilityLabel("Gimbal \(label.lowercased())")
        }
    }
}

private struct AimReadout: View {
    let gimbal: GimbalIndicatorState
    let steady: Bool
    let onRecenter: (() -> Void)?

    var body: some View {
        let tilt = "Tilt \(tiltReadoutText(gimbal.pitchDegrees ?? 0))"
        let yaw = gimbal.yawRange == nil ? nil : "Yaw \(tiltReadoutText(gimbal.yawDegrees ?? 0))"
        let spoken = [tilt, yaw].compactMap { $0 }.joined(separator: ", ")
        Button { onRecenter?() } label: {
            HStack(spacing: Space.s1) {
                if steady || onRecenter != nil { Image(.planMyLocation).font(.system(size: 20)).opacity(onRecenter == nil ? 0 : 1) }
                VStack(alignment: .leading, spacing: 0) {
                    Text(tilt)
                    if let yaw { Text(yaw) }
                }
                .font(.labelLarge)
                .monospacedDigit()
                .lineLimit(1)
                .fixedSize()
                .frame(width: steady ? FLAT_LABEL_WIDTH : nil, alignment: .leading)
            }
            .padding(.leading, Space.s2)
            .frame(minHeight: 48)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .allowsHitTesting(onRecenter != nil)
        .accessibilityLabel(onRecenter == nil ? spoken : "Recenter, \(spoken)")
    }
}

private let gimbalSends = DispatchQueue(label: "one.aircast.gimbal-sends", qos: .userInitiated)

private func sendTilt(_ pitch: Double) {
    gimbalSends.async { _ = gimbalRefusal(Qgc.call("gimbal.pitch", pitch)) }
}

private func sendYaw(_ yaw: Double) {
    gimbalSends.async { _ = gimbalRefusal(Qgc.call("gimbal.yaw", yaw)) }
}

private let GIMBAL_REFUSAL_MS = 4000
let GIMBAL_TILT_MIN = -90.0
let GIMBAL_TILT_MAX = 30.0
private let GIMBAL_IDLE_MS = 3000
private let GIMBAL_TRACK_ALPHA = 0.8
private let GIMBAL_REST_ALPHA = 0.25
private let FLAT_LABEL_WIDTH: CGFloat = 72
private let FLAT_SLIDER_LENGTH: CGFloat = 120
private let GIMBAL_NUDGE_DEG = 5.0
private let GIMBAL_STICK_LANDSCAPE: CGFloat = 104
let GIMBAL_STICK_PORTRAIT: CGFloat = 88

private struct TiltWake: Equatable {
    let shown: Double
    let dragging: Double?
    let wake: Int
}

private struct GimbalTiltSlider: View {
    let pitch: Double?
    let onRecenter: (() -> Void)?
    @State private var dragging: Double?
    @State private var lastSent: Int64 = 0
    @State private var active = true
    @State private var wake = 0

    var body: some View {
        let shown = dragging ?? (pitch ?? 0).clamped(to: GIMBAL_TILT_MIN...GIMBAL_TILT_MAX)
        VStack(spacing: 0) {
            TiltReadout(degrees: shown, onRecenter: onRecenter, onTap: { wake += 1 }, tapHint: "Tilt the gimbal")
            RailSlot { length in
            ZStack {
                if !active {
                    Color.clear
                        .contentShape(Rectangle())
                        .onTapGesture { wake += 1 }
                        .accessibilityHint("Tilt the gimbal")
                }
                if active {
                    Slider(
                        value: Binding(get: { shown }, set: { next in
                            dragging = next
                            let now = uptimeMillis()
                            if rcSendDue(now, lastSent, false) {
                                lastSent = now
                                sendTilt(next)
                            }
                        }),
                        in: GIMBAL_TILT_MIN...GIMBAL_TILT_MAX,
                        onEditingChanged: { editing in
                            guard !editing else { return }
                            dragging.map(sendTilt)
                            dragging = nil
                        }
                    )
                    .tint(Color.white.opacity(GIMBAL_TRACK_ALPHA))
                    .background(Capsule().fill(Color.white.opacity(GIMBAL_REST_ALPHA)).frame(height: 4))
                    .railSlider(length)
                    .accessibilityLabel("Gimbal tilt")
                    .transition(.opacity)
                }
            }
            .frame(width: RAIL_SLIDER_THICKNESS, height: length)
            .animation(.default, value: active)
            }
        }
        .task(id: TiltWake(shown: shown, dragging: dragging, wake: wake)) {
            active = true
            guard dragging == nil else { return }
            try? await Task.sleep(for: .milliseconds(GIMBAL_IDLE_MS))
            if !Task.isCancelled { active = false }
        }
    }
}

struct GimbalStick: View {
    let size: CGFloat
    @QgcPath(GIMBAL_INDICATOR_PATH) private var gimbalJson
    @State private var stick = RESTING_RIGHT
    @State private var hold = StickHold(sendStick)

    var body: some View {
        if let gimbal = gimbalIndicator(gimbalJson), let yawRange = gimbal.yawRange {
            let nudge = { (tilt: Double, yaw: Double) in
                if tilt != 0 { sendTilt(((gimbal.pitchDegrees ?? 0) + tilt).clamped(to: GIMBAL_TILT_MIN...GIMBAL_TILT_MAX)) }
                if yaw != 0 { sendYaw(((gimbal.yawDegrees ?? 0) + yaw).clamped(to: yawRange)) }
            }
            ThumbPad(stick: stick, reCenterY: true, description: "Gimbal joystick") { next in
                stick = next
                if next == RESTING_RIGHT { hold.stop() }
            }
            .frame(width: size, height: size)
            .accessibilityAction(named: "Tilt up") { nudge(GIMBAL_NUDGE_DEG, 0) }
            .accessibilityAction(named: "Tilt down") { nudge(-GIMBAL_NUDGE_DEG, 0) }
            .accessibilityAction(named: "Turn left") { nudge(0, -GIMBAL_NUDGE_DEG) }
            .accessibilityAction(named: "Turn right") { nudge(0, GIMBAL_NUDGE_DEG) }
            .task(id: stick == RESTING_RIGHT) {
                while stick != RESTING_RIGHT && !Task.isCancelled {
                    let push = stickAxes(stick.x, stick.y, false)
                    hold.steer(push.x, push.y)
                    try? await Task.sleep(for: .milliseconds(GIMBAL_DRAG_REPEAT_MS))
                }
            }
            .onDisappear {
                stick = RESTING_RIGHT
                hold.stop()
            }
        }
    }
}

struct RcCameraControls: View {
    let videoAims: Bool
    @Environment(\.theme) private var theme
    @Environment(FlyScreenState.self) private var flyScreen
    @HasVehicle private var hasVehicle
    @FlyIsPortrait private var portrait
    @CameraChannels private var configured
    @QgcPath(GIMBAL_INDICATOR_PATH) private var gimbalJson
    @QgcPath(VEHICLES_VIEW) private var vehiclesJson
    @QgcBool(VIDEO_RECORDING_STATE) private var streamRecording
    @SyntheticAims private var syntheticAims
    @QgcPath(SYNTHETIC_VIEW) private var syntheticJson
    @State private var tilt = PWM_CENTER
    @State private var pan = PWM_CENTER
    @State private var zoom = PWM_CENTER
    @State private var lightOn = false
    @State private var channelRecording = false

    private var state: CameraControlsState { flyScreen.cameraControls }
    private var gimbalRefused: String? { state.gimbalRefused }
    private var open: Bool { !portrait || state.open || flyScreen.layout.editing }

    var body: some View {
        let channels = rcCameraChannels(tilt: configured.tilt, pan: configured.pan, zoom: configured.zoom, light: configured.light, record: configured.record)
        let gimbalManager = gimbalJson?["shown"].bool == true
        let vehicleId = activeVehicleId(vehiclesJson)
        ZStack {
            if hasVehicle && (syntheticAims || (open && (channels.any || gimbalManager))) {
                controls(channels, gimbalManager)
            }
        }
        .onChange(of: vehicleId) {
            cameraRcControls.release()
            tilt = PWM_CENTER
            pan = PWM_CENTER
            zoom = PWM_CENTER
            lightOn = false
            channelRecording = false
        }
        .onChange(of: channels, initial: true) { _, now in restore(now) }
        .background {
            if channels.any || gimbalManager {
                OpenOnRequest(name: "gimbal") {
                    state.open = true
                    state.options = true
                }
            }
        }
        .onAppear { state.rcShown() }
        .onDisappear { state.rcGone() }
        .task(id: gimbalRefused) {
            guard gimbalRefused != nil else { return }
            try? await Task.sleep(for: .milliseconds(GIMBAL_REFUSAL_MS))
            if !Task.isCancelled { state.gimbalRefused = nil }
        }
    }

    private func restore(_ channels: RcCameraChannels) {
        tilt = cameraRcControls.held(channels.tilt) ?? tilt
        pan = cameraRcControls.held(channels.pan) ?? pan
        zoom = cameraRcControls.held(channels.zoom) ?? zoom
        lightOn = cameraRcControls.held(channels.light).map { $0 == PWM_MAX } ?? lightOn
        channelRecording = cameraRcControls.held(channels.record).map { $0 == PWM_MAX } ?? channelRecording
    }

    private func controls(_ channels: RcCameraChannels, _ gimbalManager: Bool) -> some View {
        let gimbal = gimbalIndicator(gimbalJson)
        let recording = cameraRecording(recordChannel: channels.record, channelRecording: channelRecording, streamRecording: streamRecording)
        let rcGimbal = !gimbalManager && (channels.tilt > 0 || channels.pan > 0)
        let syntheticTilt = syntheticJson?["tilt"].double.flatMap { $0.isFinite ? $0 : nil }
        let syntheticPan = syntheticJson?["pan"].double.flatMap { $0.isFinite ? $0 : nil }
        let target = recenterTarget(syntheticAims: syntheticAims, syntheticTilt: syntheticTilt, syntheticPan: syntheticPan, gimbal: gimbal)
        let state = state
        let onRecenter = { (aimed: RecenterTarget) -> (() -> Void)? in
            target == aimed ? { recenter(aimed) { state.gimbalRefused = $0 } } : nil
        }
        let options = Button { state.options = true } label: {
            Image(.tune).font(.system(size: 20)).frame(width: 48, height: 48).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Gimbal options")
        let sticks = gimbal?.yawRange != nil
        let reads = videoAims || sticks
        let optionsOffered = open && (channels.light > 0 || gimbal != nil || rcGimbal)
        return VStack(spacing: portrait ? 0 : 4) {
            HStack(spacing: 0) {
                if syntheticAims { TiltReadout(degrees: syntheticTilt ?? DEFAULT_TILT_DEG, onRecenter: onRecenter(.Synthetic)) }
                if portrait && open {
                    if let gimbal, reads { AimReadout(gimbal: gimbal, steady: !videoAims, onRecenter: onRecenter(.Gimbal)) }
                    VStack(spacing: 0) {
                        if let gimbal, !reads {
                            AimSlider(label: "Tilt", degrees: gimbal.pitchDegrees ?? 0, range: GIMBAL_TILT_MIN...GIMBAL_TILT_MAX, onAim: sendTilt)
                        }
                        sliders(channels, gimbalManager, flat: true)
                    }
                    VStack(spacing: 0) {
                        if !reads, let recenter = onRecenter(.Gimbal) {
                            Button(action: recenter) {
                                Image(.planMyLocation).font(.system(size: 20)).frame(width: 48, height: 48).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Recenter")
                            .frame(height: RAIL_SLIDER_THICKNESS)
                        }
                        if optionsOffered { options.frame(height: reads ? nil : RAIL_SLIDER_THICKNESS) }
                    }
                }
            }
            if !portrait {
                HStack(spacing: 4) {
                    if let gimbal, sticks {
                        VStack(spacing: Space.s1) {
                            GimbalStick(size: GIMBAL_STICK_LANDSCAPE)
                            HStack(spacing: 0) {
                                AimReadout(gimbal: gimbal, steady: true, onRecenter: onRecenter(.Gimbal)).osdShadow()
                                options
                            }
                        }
                    } else if let gimbal {
                        GimbalTiltSlider(pitch: gimbal.pitchDegrees, onRecenter: onRecenter(.Gimbal))
                    }
                    sliders(channels, gimbalManager, flat: false)
                }
            }
            if open && channels.record > 0 {
                CameraChip(label: "Record", selected: recording) {
                    let next = !recording
                    channelRecording = next
                    send(channels.record, next ? PWM_MAX : PWM_MIN)
                    offMainInOrder { VideoCommands.setRecording(next) }
                }
            }
            if !portrait && !sticks && optionsOffered { options }
            if let gimbalRefused {
                Text(gimbalRefused).font(.labelSmall).foregroundStyle(theme.colors.error)
            }
        }
        .padding(4)
        .background {
            if state.options {
                AircastSheet(onDismissRequest: { state.options = false }) {
                    optionsSheet(channels, gimbal, rcGimbal)
                }
            }
        }
    }

    @ViewBuilder private func sliders(_ channels: RcCameraChannels, _ gimbalManager: Bool, flat: Bool) -> some View {
        if !gimbalManager && channels.tilt > 0 { PwmSlider(label: "Tilt", channel: channels.tilt, pwm: tilt, flat: flat) { tilt = $0 } }
        if !gimbalManager && channels.pan > 0 { PwmSlider(label: "Pan", channel: channels.pan, pwm: pan, flat: flat) { pan = $0 } }
        if channels.zoom > 0 { PwmSlider(label: "Zoom", channel: channels.zoom, pwm: zoom, flat: flat) { zoom = $0 } }
    }

    private func optionsSheet(_ channels: RcCameraChannels, _ gimbal: GimbalIndicatorState?, _ rcGimbal: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Gimbal").font(.titleLarge)
            HStack(spacing: 8) {
                if channels.light > 0 {
                    CameraChip(label: "Light", selected: lightOn) {
                        lightOn.toggle()
                        send(channels.light, lightOn ? PWM_MAX : PWM_MIN)
                    }
                }
                if let gimbal, gimbal.yawLockOffered {
                    CameraChip(label: gimbal.yawLockLabel, selected: gimbal.yawLocked) {
                        let locked = gimbal.yawLocked
                        let state = state
                        Task { state.gimbalRefused = await offMain { gimbalRefusal(Qgc.call("gimbal.yawLock", !locked)) } }
                    }
                }
                if gimbal != nil {
                    Button("Recenter") {
                        let state = state
                        Task { state.gimbalRefused = await offMain { gimbalRefusal(Qgc.call("gimbal.center")) } }
                    }
                    .buttonStyle(.text)
                }
                if rcGimbal {
                    Button("Recenter") {
                        tilt = PWM_CENTER
                        pan = PWM_CENTER
                        send(channels.tilt, PWM_CENTER)
                        send(channels.pan, PWM_CENTER)
                    }
                    .buttonStyle(.text)
                }
            }
            if gimbal != nil { GimbalVideoMode() }
            if let gimbalRefused {
                Text(gimbalRefused).font(.bodySmall).foregroundStyle(theme.colors.error)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
    }
}
