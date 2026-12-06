import {suite, test} from "@testdeck/mocha";
import {assert} from "chai";

import OggPage from "../../src/ogg/oggPage";
import TestFile from "../utilities/testFile";
import {ByteVector, StringType} from "../../src/byteVector";
import {OggPageFlags, OggPageHeader} from "../../src/ogg/oggPageHeader";

@suite class Ogg_PageTests {
    private static getPages(serials: number[]): ByteVector {
        const pageNumbers = new Map<number, number>();
        const pages = serials.map((serial) => {
            const pageNumber = pageNumbers.get(serial) ?? 0;
            pageNumbers.set(serial, pageNumber + 1);
            const header = OggPageHeader.fromInfo(serial, pageNumber, OggPageFlags.None);
            const packet = ByteVector.fromString(`packet ${serial}:${pageNumber}`, StringType.Latin1);
            return OggPage.fromPackets(header, [packet]).render();
        });
        return ByteVector.concatenate(...pages);
    }

    private static readPages(data: ByteVector): {header: OggPageHeader, checksumValid: boolean}[] {
        const file = TestFile.getFile(data);
        const pages = [];
        let position = 0;
        while (position < data.length) {
            const header = OggPageHeader.fromFile(file, position);
            const size = header.size + header.dataSize;
            const page = data.subarray(position, size).toByteVector();
            const storedChecksum = page.subarray(22, 4).toUint(false);
            page.splice(22, 4, ByteVector.fromSize(4));
            pages.push({header: header, checksumValid: page.checksum === storedChecksum});
            position += size;
        }
        return pages;
    }

    @test
    public overwriteSequenceNumbers_shiftsOnlyListedStreams() {
        // Arrange
        const data = Ogg_PageTests.getPages([1, 2, 1, 2, 1]);
        const file = TestFile.getFile(data);
        const shifts = new Map<number, number>([[1, 2], [2, 0]]);

        // Act
        OggPage.overwriteSequenceNumbers(file, 0, shifts);

        // Assert
        const pages = Ogg_PageTests.readPages(data);
        assert.deepStrictEqual(
            pages.map((p) => [p.header.streamSerialNumber, p.header.pageSequenceNumber]),
            [[1, 2], [2, 0], [1, 3], [2, 1], [1, 4]]
        );
        assert.isTrue(pages.every((p) => p.checksumValid));
    }

    @test
    public overwriteSequenceNumbers_noShifts() {
        // Arrange
        const data = Ogg_PageTests.getPages([1, 1]);
        const original = data.toByteVector();
        const file = TestFile.getFile(data);

        // Act
        OggPage.overwriteSequenceNumbers(file, 0, new Map<number, number>([[1, 0]]));

        // Assert
        assert.isTrue(ByteVector.equals(data, original));
    }
}
