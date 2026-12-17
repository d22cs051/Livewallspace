import Foundation
import AVFoundation

struct MoewallsPost: Identifiable, Hashable {
    let id: String
    let title: String
    let pageURL: URL
    let category: String
    var thumbnailURL: URL?
    var downloadToken: String?
}

enum MoewallsError: LocalizedError {
    case invalidFeedURL
    case noPostsFound
    case noDownloadToken(details: String)
    case badResponse
    case invalidDownloadedContent

    var errorDescription: String? {
        switch self {
        case .invalidFeedURL:
            return "MoeWalls feed URL is invalid."
        case .noPostsFound:
            return "Could not find wallpaper posts from MoeWalls."
        case .noDownloadToken(let details):
            if details.isEmpty {
                return "Could not resolve download token for this wallpaper."
            }
            return "Could not resolve download token for this wallpaper. \(details)"
        case .badResponse:
            return "Unexpected response while communicating with MoeWalls."
        case .invalidDownloadedContent:
            return "Downloaded file is not a valid video stream."
        }
    }
}

struct MoewallsService {
    typealias ImportProgressHandler = @Sendable (_ percent: Int, _ link: URL?) -> Void

    private let userAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"
    private let requestTimeout: TimeInterval = 45
    private let session: URLSession

    init(session: URLSession = .shared) {
        self.session = session
    }

    // MARK: - Public API

    func fetchLatestPosts(page: Int = 1, limit: Int = 24) async throws -> [MoewallsPost] {
        let posts = try await fetchPostsFromWordPressAPI(page: page, limit: limit)
        guard !posts.isEmpty else {
            throw MoewallsError.noPostsFound
        }
        return posts
    }

    func downloadWallpaperVideo(from post: MoewallsPost, progress: ImportProgressHandler? = nil) async throws -> URL {
        reportProgress(progress, percent: 5, link: post.pageURL)

        print("[MoeWalls] ========== DOWNLOAD START ==========")
        print("[MoeWalls] Post: \(post.title)")
        print("[MoeWalls] URL: \(post.pageURL.absoluteString)")

        // Fetch page HTML
        guard let pageHTML = try? await fetchHTML(from: post.pageURL) else {
            throw MoewallsError.noDownloadToken(details: "could not fetch page HTML")
        }

        // Extract all potential download tokens
        let tokens = extractAllDownloadTokens(from: pageHTML)
        print("[MoeWalls] Found \(tokens.count) download token candidate(s)")

        // Try each token until one downloads actual video
        for (index, token) in tokens.enumerated() {
            print("[MoeWalls] ")
            print("[MoeWalls] Trying token \(index + 1)/\(tokens.count): \(token.prefix(30))...")

            do {
                let videoURL = try await downloadAndValidateToken(token, post: post, progress: progress, attemptNumber: index + 1)
                print("[MoeWalls] ✅ SUCCESS with token \(index + 1)")
                print("[MoeWalls] ========== DOWNLOAD COMPLETE ==========")
                return videoURL
            } catch {
                print("[MoeWalls] ❌ Token \(index + 1) failed: \(error.localizedDescription)")
            }
        }

        throw MoewallsError.noDownloadToken(details: "no valid video download token found")
    }

    // MARK: - Private Implementation

    private func downloadAndValidateToken(_ token: String, post: MoewallsPost, progress: ImportProgressHandler?, attemptNumber: Int) async throws -> URL {
        reportProgress(progress, percent: 20, link: post.pageURL)

        let downloadURL = buildDownloadURL(token: token)
        print("[MoeWalls] Download URL: \(downloadURL.absoluteString)")

        let request = makeRequest(url: downloadURL, referer: post.pageURL.absoluteString)
        let (tempURL, response) = try await session.download(for: request)

        let statusCode = (response as? HTTPURLResponse)?.statusCode ?? -1
        let contentType = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type") ?? "unknown"

        print("[MoeWalls] Status: \(statusCode), Content-Type: \(contentType)")

        guard (200...299).contains(statusCode) else {
            throw MoewallsError.badResponse
        }

        // Validate it's actually a video, not thumbnail/image
        let isVideo = try await validateVideoFile(at: tempURL, response: response)
        guard isVideo else {
            try FileManager.default.removeItem(at: tempURL)
            throw MoewallsError.invalidDownloadedContent
        }

        reportProgress(progress, percent: 75, link: downloadURL)

        // Save to destination
        let fileSize = try FileManager.default.attributesOfItem(atPath: tempURL.path)[.size] as? NSNumber
        print("[MoeWalls] ✓ Valid video downloaded (\(fileSize?.int64Value ?? 0) bytes)")

        let destination = try destinationURL(for: post.title, response: response)
        let manager = FileManager.default
        if manager.fileExists(atPath: destination.path) {
            try manager.removeItem(at: destination)
        }
        try manager.moveItem(at: tempURL, to: destination)

        print("[MoeWalls] Saved: \(destination.lastPathComponent)")
        reportProgress(progress, percent: 90, link: downloadURL)

        return destination
    }

    private func validateVideoFile(at fileURL: URL, response: URLResponse) async throws -> Bool {
        // Check MIME type first
        if let mimeType = response.mimeType?.lowercased() {
            if mimeType.hasPrefix("video/") {
                print("[MoeWalls] ✓ MIME: video/*")
                return true
            }
            if mimeType.hasPrefix("image/") {
                print("[MoeWalls] ❌ MIME: image/* (thumbnail)")
                return false
            }
            if mimeType.contains("html") || mimeType.contains("json") || mimeType.contains("text") {
                print("[MoeWalls] ❌ MIME: \(mimeType) (not a file)")
                return false
            }
        }

        // Check file signature
        let handle = try FileHandle(forReadingFrom: fileURL)
        defer { try? handle.close() }
        let signature = handle.readData(ofLength: 64)

        // MP4 signature
        if signature.count >= 8 && signature.subdata(in: 4..<8) == Data([0x66, 0x74, 0x79, 0x70]) {
            print("[MoeWalls] ✓ File: MP4")
            return true
        }

        // WebM signature
        if signature.count >= 4 && signature.subdata(in: 0..<4) == Data([0x1A, 0x45, 0xDF, 0xA3]) {
            print("[MoeWalls] ✓ File: WebM")
            return true
        }

        // Reject image signatures
        if signature.count >= 2 && signature[0...1] == Data([0xFF, 0xD8]) {
            print("[MoeWalls] ❌ File: JPEG image")
            return false
        }
        if signature.count >= 8 && signature[0...7] == Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
            print("[MoeWalls] ❌ File: PNG image")
            return false
        }

        // Final check: AVURLAsset for video tracks
        let asset = AVURLAsset(url: fileURL)
        let tracks = try await asset.loadTracks(withMediaType: .video)
        if !tracks.isEmpty {
            print("[MoeWalls] ✓ File: Has video tracks")
            return true
        }

        print("[MoeWalls] ❌ File: No video detected")
        return false
    }

    private func extractAllDownloadTokens(from html: String) -> [String] {
        var tokens: [String] = []

        // Pattern 1: lcc-wall data-url attribute
        let lccPattern = "(?is)<a[^>]*class=\"[^\"]*lcc-wall[^\"]*\"[^>]*data-url=\"([^\"]+)\""
        if let regex = try? NSRegularExpression(pattern: lccPattern) {
            let range = NSRange(html.startIndex..<html.endIndex, in: html)
            for match in regex.matches(in: html, range: range) {
                if let tokenRange = Range(match.range(at: 1), in: html) {
                    let token = String(html[tokenRange])
                    if let sanitized = sanitizeToken(token) {
                        tokens.append(sanitized)
                    }
                }
            }
        }

        // Pattern 2: go.moewalls.com direct URLs with video parameter
        let goPattern = "(?is)go\\.moewalls\\.com/download\\.php\\?video=([A-Za-z0-9_\\-+%/=]{8,})"
        if let regex = try? NSRegularExpression(pattern: goPattern) {
            let range = NSRange(html.startIndex..<html.endIndex, in: html)
            for match in regex.matches(in: html, range: range) {
                if let tokenRange = Range(match.range(at: 1), in: html) {
                    let token = String(html[tokenRange])
                    if let sanitized = sanitizeToken(token), !tokens.contains(sanitized) {
                        tokens.append(sanitized)
                    }
                }
            }
        }

        // Pattern 3: Other data-url attributes
        let dataPattern = "(?is)data-url=\"([A-Za-z0-9_\\-+%/=]{8,})\""
        if let regex = try? NSRegularExpression(pattern: dataPattern) {
            let range = NSRange(html.startIndex..<html.endIndex, in: html)
            for match in regex.matches(in: html, range: range) {
                if let tokenRange = Range(match.range(at: 1), in: html) {
                    let token = String(html[tokenRange])
                    if !token.lowercased().contains("facebook") && !token.lowercased().contains("twitter") {
                        if let sanitized = sanitizeToken(token), !tokens.contains(sanitized) {
                            tokens.append(sanitized)
                        }
                    }
                }
            }
        }

        return tokens
    }

    private func sanitizeToken(_ token: String) -> String? {
        let cleaned = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard cleaned.count >= 8 else { return nil }

        let lowered = cleaned.lowercased()
        if lowered.contains("javascript:") || lowered.contains("document.") || lowered.contains("http") {
            return nil
        }

        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-+%/=.")
        guard cleaned.unicodeScalars.allSatisfy({ allowed.contains($0) }) else {
            return nil
        }

        return cleaned
    }

    private func buildDownloadURL(token: String) -> URL {
        var components = URLComponents(string: "https://go.moewalls.com/download.php")!
        components.queryItems = [URLQueryItem(name: "video", value: token)]
        return components.url!
    }

    private func fetchHTML(from url: URL) async throws -> String {
        let request = makeRequest(url: url)
        let (data, response) = try await session.data(for: request)
        let statusCode = (response as? HTTPURLResponse)?.statusCode ?? -1
        guard (200...299).contains(statusCode) else {
            throw MoewallsError.badResponse
        }
        guard let html = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) else {
            throw MoewallsError.badResponse
        }
        return html
    }

    private func makeRequest(url: URL, referer: String? = nil) -> URLRequest {
        var request = URLRequest(url: url)
        request.timeoutInterval = requestTimeout
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue("en-US,en;q=0.9", forHTTPHeaderField: "Accept-Language")
        request.setValue("*/*", forHTTPHeaderField: "Accept")
        request.setValue("https://moewalls.com", forHTTPHeaderField: "Origin")
        if let referer {
            request.setValue(referer, forHTTPHeaderField: "Referer")
        }
        return request
    }

    private func destinationURL(for title: String, response: URLResponse) throws -> URL {
        let manager = FileManager.default
        let appSupport = manager.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let folder = appSupport.appendingPathComponent("Livewallspace/Downloads", isDirectory: true)
        try manager.createDirectory(at: folder, withIntermediateDirectories: true)

        let fileName = sanitizeFileName(title) + ".mp4"
        return folder.appendingPathComponent(fileName)
    }

    private func sanitizeFileName(_ value: String) -> String {
        return value.replacingOccurrences(of: "[^A-Za-z0-9_-]", with: "-", options: .regularExpression)
    }

    private func fetchPostsFromWordPressAPI(page: Int, limit: Int) async throws -> [MoewallsPost] {
        var components = URLComponents(string: "https://moewalls.com/wp-json/wp/v2/posts")!
        components.queryItems = [
            URLQueryItem(name: "page", value: String(max(1, page))),
            URLQueryItem(name: "per_page", value: String(min(max(1, limit), 50))),
            URLQueryItem(name: "_embed", value: "1")
        ]

        let request = makeRequest(url: components.url!)
        let (data, response) = try await session.data(for: request)
        let statusCode = (response as? HTTPURLResponse)?.statusCode ?? -1
        guard (200...299).contains(statusCode) else {
            throw MoewallsError.invalidFeedURL
        }

        let decoded = try JSONDecoder().decode([WordPressPost].self, from: data)
        return decoded.compactMap { post in
            guard let pageURL = URL(string: post.link), pageURL.absoluteString.contains("live-wallpaper") else {
                return nil
            }
            let cleanTitle = post.title.rendered.replacingOccurrences(of: "&[a-z]+;", with: "", options: .regularExpression)
            guard !cleanTitle.isEmpty else { return nil }

            return MoewallsPost(
                id: post.link,
                title: cleanTitle,
                pageURL: pageURL,
                category: "MoeWalls",
                thumbnailURL: post.embedded?.featuredMedia?.first?.sourceURL.flatMap(URL.init(string:)),
                downloadToken: nil
            )
        }
    }

    private func reportProgress(_ progress: ImportProgressHandler?, percent: Int, link: URL?) {
        let clamped = min(100, max(0, percent))
        progress?(clamped, link)
    }
}

// MARK: - WordPress API Models

private struct WordPressPost: Decodable {
    let id: Int
    let title: LocalizedString
    let link: String
    let content: LocalizedString?
    let excerpt: LocalizedString?
    let embedded: EmbeddedData?

    enum CodingKeys: String, CodingKey {
        case id, title, link, content, excerpt
        case embedded = "_embedded"
    }
}

private struct LocalizedString: Decodable {
    let rendered: String
}

private struct EmbeddedData: Decodable {
    let featuredMedia: [FeaturedMedia]?

    enum CodingKeys: String, CodingKey {
        case featuredMedia = "wp:featuredmedia"
    }
}

private struct FeaturedMedia: Decodable {
    let sourceURL: String?

    enum CodingKeys: String, CodingKey {
        case sourceURL = "source_url"
    }
}
