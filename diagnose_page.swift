import Foundation

let url = URL(string: "https://moewalls.com/pixel-art/midnight-drive-city-lights-pixel-live-wallpaper/")!
var request = URLRequest(url: url)
request.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36", forHTTPHeaderField: "User-Agent")

let (data, _) = try await URLSession.shared.data(for: request)
let html = String(data: data, encoding: .utf8) ?? ""

// Find all lcc-wall buttons
let lccPattern = "(?is)<a[^>]*class=\"[^\"]*lcc-wall[^\"]*\"[^>]*data-url=\"([^\"]+)\""
if let regex = try? NSRegularExpression(pattern: lccPattern) {
    let range = NSRange(html.startIndex..<html.endIndex, in: html)
    let matches = regex.matches(in: html, range: range)
    print("Found \(matches.count) lcc-wall buttons:")
    for (i, match) in matches.enumerated() {
        if let tokenRange = Range(match.range(at: 1), in: html) {
            let token = String(html[tokenRange])
            print("  Token \(i+1): \(token.prefix(50))...")
        }
    }
}

// Find context around lcc-wall buttons
let contextPattern = "(?is)<[^>]*class=\"[^\"]*lcc-wall[^\"]*\"[^>]*>[^<]*midnight|cyberpunk[^<]*<"
if let regex = try? NSRegularExpression(pattern: contextPattern) {
    let range = NSRange(html.startIndex..<html.endIndex, in: html)
    let matches = regex.matches(in: html, range: range)
    print("\nFound \(matches.count) contextual matches for wallpaper names:")
    for match in matches {
        if let matchRange = Range(match.range, in: html) {
            let context = String(html[matchRange])
            print("  \(context.prefix(100))")
        }
    }
}

// Check the page title
if let titleRange = html.range(of: "<title>(.*?)</title>", options: .regularExpression) {
    print("\nPage title: \(html[titleRange])")
}
