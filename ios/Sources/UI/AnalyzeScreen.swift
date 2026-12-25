import SwiftUI

enum AnalyzeSection: CaseIterable {
    case FlightData, Live, Vehicle

    var title: String {
        switch self {
        case .FlightData: "Flight data"
        case .Live: "Live"
        case .Vehicle: "Vehicle"
        }
    }
}

private let FIRMWARE_DESCRIPTION = "Latest releases; iOS cannot flash a board over USB"

struct AnalyzePage: Hashable {
    let name: String
    let label: String
    let description: String
    let section: AnalyzeSection
    let icon: Icon
    var requiresVehicle = false
    let screen: () -> AnyView

    static func == (one: AnalyzePage, other: AnalyzePage) -> Bool { one.name == other.name }

    func hash(into hasher: inout Hasher) { hasher.combine(name) }

    static let LogDownload = AnalyzePage(name: "LogDownload", label: "Flight logs", description: "Download flight logs from the vehicle", section: .FlightData, icon: .download, requiresVehicle: true) { AnyView(LogDownloadScreen()) }
    static let Vibration = AnalyzePage(name: "Vibration", label: "Vibration", description: "Accelerometer vibration levels and clipping", section: .Live, icon: .vibration, requiresVehicle: true) { AnyView(VibrationScreen()) }
    static let Console = AnalyzePage(name: "Console", label: "Console", description: "Vehicle shell over MAVLink", section: .Live, icon: .terminal, requiresVehicle: true) { AnyView(ConsoleScreen()) }
    static let Messages = AnalyzePage(name: "Messages", label: "Messages", description: "What the vehicle has said since it connected", section: .Live, icon: .description) { AnyView(VehicleMessagesPage()) }
    static let Firmware = AnalyzePage(name: "Firmware", label: "Firmware", description: FIRMWARE_DESCRIPTION, section: .Vehicle, icon: .developerBoard) { AnyView(FirmwareScreen()) }
    static let allCases = [LogDownload, Vibration, Console, Messages, Firmware]
}

private let ANALYZE_TOOLS = MODULES.flatMap(\.tools)

let ANALYZE_PAGES = AnalyzePage.allCases.flatMap { page in [page] + ANALYZE_TOOLS.filter { $0.after == page }.map(\.page) }

func analyzeStatus(_ page: AnalyzePage, _ unread: Int, _ vibration: String?) -> (String, SetupState) {
    if page == .Messages && unread > 0 { return ("\(unread)", .NeedsAttention) }
    if page == .Vibration && ["danger", "warning"].contains(vibration) { return (severityLabel(vibration), .NeedsAttention) }
    if page == .Vibration && vibration == "normal" { return (severityLabel(vibration), .Done) }
    return ("", .Neutral)
}

func analyzeSubtitle(_ page: AnalyzePage, _ messages: [VehicleMessage], vibration: VibrationReading? = nil) -> String {
    switch page {
    case .Messages where !messages.isEmpty: severitySummary(messages)
    case .Vibration: vibration.flatMap(vibrationGlance) ?? page.description
    default: page.description
    }
}

let REQUIRES_VEHICLE = "Requires a connected vehicle"

func analyzeGate(_ page: AnalyzePage, _ connected: Bool) -> String? {
    page.requiresVehicle && !connected ? REQUIRES_VEHICLE : nil
}

func analyzeNote(_ page: AnalyzePage, _ connected: Bool, _ vibration: String?) -> String? {
    connected && page == .Vibration ? vibration : nil
}

private struct ToolRowLabel: View {
    let tool: AnalyzeTool
    @QgcPath private var live: JSON?

    init(tool: AnalyzeTool) {
        self.tool = tool
        _live = QgcPath(tool.livePath)
    }

    var body: some View {
        NativeRowLabel(title: tool.page.label, subtitle: Text(tool.liveText(live) ?? tool.page.description), icon: tool.page.icon, chevron: false)
    }
}

private struct AnalyzePageList: View {
    @Binding var selection: AnalyzePage?
    @Environment(\.theme) private var theme
    @HasVehicle private var connected
    @QgcPath(VIBRATION_VIEW) private var vibrationJson
    @QgcPath(MESSAGES) private var messagesJson

    var body: some View {
        let caveat = vibrationCaveat(vibrationJson)
        let vibration = vibrationReading(vibrationJson)
        let vibrationLevel = vibration.flatMap(worstSeverity)
        let unread = unreadCount(messagesJson)
        let messages = vehicleMessages(messagesJson)
        List(selection: $selection) {
            Text("Logs and tools for the connected vehicle")
                .font(.subheadline)
                .foregroundStyle(Color.secondary)
                .listRowBackground(Color.clear)
            ForEach(AnalyzeSection.allCases.filter { section in ANALYZE_PAGES.contains { $0.section == section } }, id: \.self) { section in
                Section {
                    ForEach(ANALYZE_PAGES.filter { $0.section == section }, id: \.self) { page in
                        let (status, state) = analyzeStatus(page, unread, vibrationLevel)
                        let subtitle = [analyzeSubtitle(page, messages, vibration: vibration), analyzeNote(page, connected, caveat)]
                            .compactMap { $0 }
                            .joined(separator: "\n")
                        NavigationLink(value: page) {
                            if let tool = ANALYZE_TOOLS.first(where: { $0.page == page }) {
                                ToolRowLabel(tool: tool)
                            } else {
                                NativeRowLabel(
                                    title: page.label,
                                    subtitle: subtitle.isBlank ? nil : Text(subtitle),
                                    status: status,
                                    statusColor: state == .Neutral ? nil : setupStateColor(state, theme),
                                    icon: page.icon,
                                    iconTint: state == .NeedsAttention ? theme.aircast.warning : nil,
                                    chevron: false
                                )
                            }
                        }
                    }
                } header: {
                    SectionHeader(text: section.title)
                }
            }
        }
        .environment(\.LocalNativeList, true)
        .navigationTitle("Analyze")
        .navigationBarTitleDisplayMode(.large)
    }
}

private let TOAST_SHORT_MS = 2000

struct AnalyzeScreen: View {
    let page: AnalyzePage?
    let onSelect: (AnalyzePage?) -> Void
    @Environment(AppNavigationState.self) private var navigation
    @Environment(\.theme) private var theme
    @State private var toast: String?

    private var selection: Binding<AnalyzePage?> {
        Binding(get: { page }, set: { next in if next != page { switchTo(next) } })
    }

    private var compactColumn: Binding<NavigationSplitViewColumn> {
        Binding(get: { page == nil ? .sidebar : .detail }, set: { shown in if shown == .sidebar && page != nil { switchTo(nil) } })
    }

    private func switchTo(_ next: AnalyzePage?) {
        if page != nil, let refused = navigationRefusal(navigation.blockedReason, true) {
            toast = refused
        } else {
            onSelect(next)
        }
    }

    var body: some View {
        NavigationSplitView(preferredCompactColumn: compactColumn) {
            AnalyzePageList(selection: selection)
        } detail: {
            if let page {
                AnalyzePageBody(page: page)
                    .id(page)
                    .nativePage(page.label)
            } else {
                EmptyState(icon: .analytics, title: "Analyze", text: "Choose a tool on the left.")
            }
        }
        .overlay(alignment: .bottom) {
            if let toast {
                Text(toast)
                    .font(.bodyMedium)
                    .foregroundStyle(theme.colors.inverseOnSurface)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                    .background(theme.colors.inverseSurface, in: Capsule())
                    .padding(.bottom, 24)
                    .transition(.opacity)
            }
        }
        .task(id: toast) {
            guard toast != nil, (try? await Task.sleep(for: .milliseconds(TOAST_SHORT_MS))) != nil else { return }
            toast = nil
        }
    }
}

private struct AnalyzePageBody: View {
    let page: AnalyzePage
    @Environment(\.theme) private var theme
    @HasVehicle private var connected
    @QgcPath(VEHICLES_VIEW) private var vehiclesJson

    var body: some View {
        let gate = analyzeGate(page, connected)
        let reloadKey = page.requiresVehicle ? activeVehicleId(vehiclesJson) : nil
        Group {
            if let gate {
                EmptyState(icon: page.icon, title: gate, text: "")
            } else {
                page.screen().id(reloadKey)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(theme.colors.surface)
    }
}
