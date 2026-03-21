// swift-tools-version: 6.1
import PackageDescription

let package = Package(
    name: "tutu-screentime",
    platforms: [
        .macOS(.v15)
    ],
    products: [
        .executable(name: "tutu-screentime", targets: ["TutuScreenTimeApp"])
    ],
    targets: [
        .target(
            name: "TutuScreenTimeCore",
            path: "Sources/TutuScreenTimeCore",
            resources: [
                .process("Resources")
            ]
        ),
        .executableTarget(
            name: "TutuScreenTimeApp",
            dependencies: ["TutuScreenTimeCore"],
            path: "Sources/TutuScreenTimeApp"
        ),
        .testTarget(
            name: "TutuScreenTimeTests",
            dependencies: ["TutuScreenTimeCore"],
            path: "Tests/TutuScreenTimeTests"
        )
    ]
)
