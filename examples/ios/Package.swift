// swift-tools-version: 5.9
import PackageDescription

let package = Package(
  name: "V5mdExample",
  platforms: [
    .iOS(.v16)
  ],
  products: [
    .library(
      name: "V5mdExample",
      targets: ["V5mdExample"]
    )
  ],
  targets: [
    .target(
      name: "V5mdExample",
      path: "Sources"
    )
  ]
)
