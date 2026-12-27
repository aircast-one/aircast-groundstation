import SwiftUI

private let TRACK_HEIGHT: CGFloat = 64

private let HOLD_TRACK_FILL_ALPHA = 0.45
private let THUMB_INSET: CGFloat = 6
private let THUMB_NUDGE: CGFloat = 28

func holdLabel(_ name: String) -> String { name.isBlank ? "Slide to confirm" : "Slide to \(name.lowercased())" }

struct HoldToConfirm: View {
    let label: String
    var destructive: Bool = false
    var enabled: Bool = true
    let onConfirm: () -> Void
    @Environment(\.theme) private var theme
    @State private var progress = 0.0
    @State private var nudge: CGFloat = 0

    var body: some View {
        let accent = destructive ? theme.colors.error : theme.colors.primary
        let track = destructive ? theme.colors.errorContainer : theme.colors.primaryContainer
        let onTrack = destructive ? theme.colors.onErrorContainer : theme.colors.onPrimaryContainer
        ZStack {
            GeometryReader { geo in
                let slid = (geo.size.width - TRACK_HEIGHT) * progress + nudge
                Capsule().fill(accent.opacity(HOLD_TRACK_FILL_ALPHA)).frame(width: slid > 0 ? TRACK_HEIGHT + slid : 0)
                Image(systemName: "chevron.right.2")
                    .font(.system(size: 20, weight: .bold))
                    .foregroundStyle(track)
                    .frame(width: TRACK_HEIGHT - 2 * THUMB_INSET, height: TRACK_HEIGHT - 2 * THUMB_INSET)
                    .background(onTrack, in: Circle())
                    .padding(THUMB_INSET)
                    .offset(x: slid)
            }
            Text(label)
                .font(.labelLarge)
                .foregroundStyle(onTrack)
                .lineLimit(2)
                .multilineTextAlignment(.center)
                .padding(.leading, TRACK_HEIGHT)
                .padding(.trailing, Space.s4)
        }
        .frame(maxWidth: .infinity)
        .frame(height: TRACK_HEIGHT)
        .background(track)
        .clipShape(Capsule())
        .opacity(enabled ? 1 : DISABLED_ALPHA)
        .contentShape(Capsule())
        .rememberHold(label, enabled, onTap: hint, onHold: onConfirm, label: label, progress: $progress)
    }

    private func hint() {
        withAnimation(.easeOut(duration: 0.18)) { nudge = THUMB_NUDGE } completion: {
            withAnimation(.bouncy) { nudge = 0 }
        }
    }
}
