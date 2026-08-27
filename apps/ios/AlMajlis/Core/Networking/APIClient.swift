import Foundation

/// Errors surfaced to the UI. The API returns a stable `code` plus bilingual
/// text; we prefer the code so the app can localise with its own strings and
/// fall back to the server's message for anything it doesn't know about.
enum APIError: LocalizedError, Equatable {
    case unauthorized
    case server(code: String, message: String, details: [String: String])
    case network(String)
    case decoding(String)

    var errorDescription: String? {
        switch self {
        case .unauthorized:
            return L10n.string("error.unauthorized")
        case let .server(code, message, _):
            // A known code gets an app-localised string; otherwise trust the server.
            let localised = L10n.string(code, fallback: message)
            return localised
        case let .network(message):
            return message.isEmpty ? L10n.string("error.network") : message
        case let .decoding(message):
            return message
        }
    }

    var code: String? {
        if case let .server(code, _, _) = self { return code }
        return nil
    }
}

private struct APIErrorEnvelope: Decodable {
    struct Payload: Decodable {
        let code: String
        let message: String
        let messageAr: String
        let messageEn: String
    }
    let error: Payload
}

/// Thin async/await HTTP client for the Al Majlis API.
///
/// Token refresh is handled here rather than in each view model: a 401 triggers
/// one refresh attempt, and the original request is replayed once. Concurrent
/// 401s share a single refresh task so a screen with three parallel loads
/// doesn't burn three refresh tokens.
actor APIClient {
    static let shared = APIClient()

    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder
    private var refreshTask: Task<Void, Error>?

    /// Injected so tests can point at a stub server.
    private let baseURL: URL

    init(baseURL: URL = AppConfig.apiBaseURL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session

        decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let raw = try container.decode(String.self)
            if let date = DateFormatters.iso8601WithFractional.date(from: raw)
                ?? DateFormatters.iso8601.date(from: raw) {
                return date
            }
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Bad date: \(raw)")
        }

        encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
    }

    // MARK: - Requests

    func send<Response: Decodable>(_ endpoint: Endpoint, as type: Response.Type = Response.self) async throws -> Response {
        let data = try await perform(endpoint, allowRefresh: true)
        if Response.self == EmptyResponse.self, let empty = EmptyResponse() as? Response {
            return empty
        }
        do {
            return try decoder.decode(Response.self, from: data)
        } catch {
            throw APIError.decoding(String(describing: error))
        }
    }

    private func perform(_ endpoint: Endpoint, allowRefresh: Bool) async throws -> Data {
        let request = try await buildRequest(for: endpoint)

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.network(error.localizedDescription)
        }

        guard let http = response as? HTTPURLResponse else {
            throw APIError.network("")
        }

        switch http.statusCode {
        case 200..<300:
            return data

        case 401 where endpoint.requiresAuth && allowRefresh:
            try await refreshSession()
            return try await perform(endpoint, allowRefresh: false)

        case 401:
            await TokenStore.shared.clear()
            throw APIError.unauthorized

        default:
            if let envelope = try? decoder.decode(APIErrorEnvelope.self, from: data) {
                throw APIError.server(
                    code: envelope.error.code,
                    message: L10n.isArabic ? envelope.error.messageAr : envelope.error.messageEn,
                    details: [:]
                )
            }
            throw APIError.network("HTTP \(http.statusCode)")
        }
    }

    private func buildRequest(for endpoint: Endpoint) async throws -> URLRequest {
        var components = URLComponents(
            url: baseURL.appendingPathComponent(endpoint.path),
            resolvingAgainstBaseURL: false
        )
        if !endpoint.query.isEmpty {
            components?.queryItems = endpoint.query.map(URLQueryItem.init(name:value:))
        }
        guard let url = components?.url else {
            throw APIError.network("")
        }

        var request = URLRequest(url: url)
        request.httpMethod = endpoint.method.rawValue
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        // The server localises its own error text from this header.
        request.setValue(L10n.currentLanguage.rawValue, forHTTPHeaderField: "Accept-Language")
        request.httpBody = endpoint.body

        if endpoint.requiresAuth, let token = await TokenStore.shared.accessToken {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return request
    }

    // MARK: - Refresh

    /// One in-flight refresh at a time; parallel callers await the same task.
    private func refreshSession() async throws {
        if let existing = refreshTask {
            return try await existing.value
        }
        let task = Task<Void, Error> { [baseURL, session, decoder] in
            guard let refreshToken = await TokenStore.shared.refreshToken else {
                await TokenStore.shared.clear()
                throw APIError.unauthorized
            }

            var request = URLRequest(url: baseURL.appendingPathComponent("auth/refresh"))
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: ["refreshToken": refreshToken])

            let (data, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                await TokenStore.shared.clear()
                throw APIError.unauthorized
            }
            let tokens = try decoder.decode(TokenPair.self, from: data)
            await TokenStore.shared.save(tokens)
        }
        refreshTask = task
        defer { refreshTask = nil }
        return try await task.value
    }
}

struct EmptyResponse: Decodable {}

enum DateFormatters {
    static let iso8601: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter
    }()

    static let iso8601WithFractional: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()
}
