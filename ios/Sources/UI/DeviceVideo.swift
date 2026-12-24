import Foundation

struct PublicSharing: Equatable {
    let status: DeviceBadge
    let on: Bool
    let needsCloud: Bool
}

struct DevicePageLink: Equatable {
    let title: String
    let href: String
    let summary: String
}

struct VideoView: Equatable {
    let sharing: PublicSharing
    let engineering: DevicePageLink
}

private func parseSharing(_ json: JSON) -> PublicSharing {
    PublicSharing(status: parseBadge(json["status"].objectOrNil), on: json["on"].bool, needsCloud: json["needsCloud"].bool)
}

private func parsePageLink(_ json: JSON?) -> DevicePageLink {
    DevicePageLink(title: json?["title"].string ?? "", href: json?["href"].string ?? "", summary: json?["summary"].string ?? "")
}

func parseVideo(_ json: JSON) -> VideoView? {
    guard let sharing = json["sharing"].objectOrNil else { return nil }
    return VideoView(sharing: parseSharing(sharing), engineering: parsePageLink(json["engineering"].objectOrNil))
}
