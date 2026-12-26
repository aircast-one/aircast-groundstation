import SwiftUI

private let DEVICE_VIEW = "view.device(aircraft)"

private enum DeviceLevel {
    static let Ready = 0
    static let Warn = 1
    static let Blocked = 2
}

struct DeviceTrouble: Equatable {
    let origin: String
    let name: String
    let level: Int
    let headline: String
}

func deviceTrouble(_ json: JSON?) -> DeviceTrouble? {
    guard let json, let view = json["view"].objectOrNil else { return nil }
    let trouble = DeviceTrouble(origin: json["origin"].string, name: view["name"].string, level: view["level"].int(0), headline: view["headline"].string)
    return trouble.headline.isEmpty || trouble.level == DeviceLevel.Ready ? nil : trouble
}

func chipText(_ trouble: DeviceTrouble) -> String { trouble.name.isEmpty ? trouble.headline : "\(trouble.name) · \(trouble.headline)" }

private func deviceLevelColor(_ level: Int, _ theme: Theme) -> Color {
    switch level {
    case DeviceLevel.Warn: theme.aircast.warning
    case DeviceLevel.Blocked: theme.aircast.alert
    default: theme.colors.onSurfaceVariant
    }
}

struct DeviceStatusChip: View {
    @Environment(\.openURL) private var openURL
    @Environment(\.theme) private var theme
    @Environment(\.flyOsd) private var flyOsd
    @FlyIsPortrait private var portrait
    @QgcPath(DEVICE_VIEW) private var json: JSON?

    var body: some View {
        if let shown = deviceTrouble(json) {
            let backdrop = osdBackdrop(Color.black.opacity(0.45), flyOsd)
            Button {
                if let home = URL(string: shown.origin) { openURL(home) }
            } label: {
                if portrait {
                    Image(.developerBoard)
                        .font(.system(size: 20))
                        .frame(width: 40, height: 40)
                        .overlay(alignment: .topTrailing) {
                            Circle()
                                .fill(deviceLevelColor(shown.level, theme))
                                .frame(width: 10, height: 10)
                                .overlay(Circle().stroke(Color.black.opacity(0.4), lineWidth: 2))
                                .padding(6)
                        }
                        .background(backdrop, in: Circle())
                } else {
                    HStack(spacing: 8) {
                        Circle().fill(deviceLevelColor(shown.level, theme)).frame(width: 8, height: 8)
                        Text(chipText(shown)).font(.labelLarge).lineLimit(1).truncationMode(.tail)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .frame(maxWidth: 320)
                    .background(backdrop, in: Capsule())
                }
            }
            .buttonStyle(.plain)
            .foregroundStyle(theme.aircast.outdoorForeground)
            .accessibilityLabel("\(shown.name): \(shown.headline)")
        }
    }
}
