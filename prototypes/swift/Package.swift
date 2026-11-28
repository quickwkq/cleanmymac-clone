// swift-tools-version: 5.9
import PackageDescription

var products: [Product] = [.library(name: "CleanMacCore", targets: ["CleanMacCore"])]
var targets: [Target] = [
    .target(name: "CleanMacCore"),
    .testTarget(name: "CleanMacCoreTests", dependencies: ["CleanMacCore"])
]
#if os(macOS)
products.append(.executable(name: "CleanMac", targets: ["CleanMac"]))
targets.append(.executableTarget(name: "CleanMac", dependencies: ["CleanMacCore"]))
#endif

let package = Package(
    name: "CleanMac",
    platforms: [.macOS(.v13)],
    products: products,
    targets: targets
)
