import {assert} from "chai";
import {suite, test} from "@testdeck/mocha";

import * as fs from "fs";
import ExtendedFileTests from "./utilities/extendedFileTests";
import TestConstants from "./utilities/testConstants";
import Utilities from "./utilities/utilities";
import {ByteVector, File, Picture, StringType} from "../src";
import {StandardFileTests, TestTagLevel} from "./utilities/standardFileTests";

@suite class Ogg_Opus_FileTests {
    private static readonly sampleFilePath = TestConstants.getSampleFilePath("sample.opus");
    private static readonly tmpFileName = "tmpwrite.opus";

    private static file: File;

    public static before() {
        Ogg_Opus_FileTests.file = File.createFromPath(Ogg_Opus_FileTests.sampleFilePath);
    }

    public static after() {
        if (Ogg_Opus_FileTests.file) { Ogg_Opus_FileTests.file.dispose(); }
    }

    @test
    public readAudioProperties() {
        assert.strictEqual(Ogg_Opus_FileTests.file.properties.audioBitrate, 0);
        assert.strictEqual(Ogg_Opus_FileTests.file.properties.audioChannels, 2);
        assert.strictEqual(Ogg_Opus_FileTests.file.properties.audioSampleRate, 44100);
        assert.strictEqual(Ogg_Opus_FileTests.file.properties.bitsPerSample, 0);
        assert.approximately(Ogg_Opus_FileTests.file.properties.durationMilliseconds, 5232, 10);
        // TODO: Figure out why we're off by around 10
    }

    @test
    public readTags() {
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.album, "Opus album");
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.firstPerformer, "Opus artist");
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.description, "Opus comment");
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.firstGenre, "Acid Punk");
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.title, "Opus title");
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.track, 6);
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.trackCount, 7);
        assert.strictEqual(Ogg_Opus_FileTests.file.tag.year, 1234);
    }

    @test
    public writeStandardTags() {
        const tmpFilePath = TestConstants.getTempFilePath(Ogg_Opus_FileTests.tmpFileName);
        StandardFileTests.writeStandardTags(Ogg_Opus_FileTests.sampleFilePath, tmpFilePath, TestTagLevel.Medium);
    }

    @test
    public writeExtendedTags() {
        const tmpFilePath = TestConstants.getTempFilePath(Ogg_Opus_FileTests.tmpFileName);
        ExtendedFileTests.writeExtendedTags(Ogg_Opus_FileTests.sampleFilePath, tmpFilePath);
    }

    @test
    public writeStandardPictures() {
        const tmpFilePath = TestConstants.getTempFilePath(Ogg_Opus_FileTests.tmpFileName);
        StandardFileTests.writeStandardPictures(Ogg_Opus_FileTests.sampleFilePath, tmpFilePath);
    }

    @test
    public writePictureSpanningPages_keepsPageSequence() {
        // Arrange - a picture too big for one Ogg page pushes the audio pages along
        const tmpFilePath = TestConstants.getTempFilePath(Ogg_Opus_FileTests.tmpFileName);
        fs.copyFileSync(Ogg_Opus_FileTests.sampleFilePath, tmpFilePath);
        const pictureData = ByteVector.fromSize(100000, 0x55);

        try {
            // Act
            const file = File.createFromPath(tmpFilePath);
            file.tag.pictures = [Picture.fromData(pictureData)];
            file.save();
            file.dispose();

            // Assert
            const data = ByteVector.fromPath(tmpFilePath);
            const nextSequence = new Map<number, number>();
            let position = 0;
            while (position < data.length) {
                assert.isTrue(data.containsAt(ByteVector.fromString("OggS", StringType.Latin1), position));
                const serial = data.subarray(position + 14, 4).toUint(false);
                const sequence = data.subarray(position + 18, 4).toUint(false);
                assert.strictEqual(sequence, nextSequence.get(serial) ?? 0, `page at ${position}`);
                nextSequence.set(serial, sequence + 1);

                const segmentCount = data.get(position + 26);
                let size = 27 + segmentCount;
                for (let i = 0; i < segmentCount; i++) {
                    size += data.get(position + 27 + i);
                }
                const page = data.subarray(position, size).toByteVector();
                const storedChecksum = page.subarray(22, 4).toUint(false);
                page.splice(22, 4, ByteVector.fromSize(4));
                assert.strictEqual(page.checksum, storedChecksum, `checksum of page at ${position}`);

                position += size;
            }

            const readBack = File.createFromPath(tmpFilePath);
            assert.isTrue(ByteVector.equals(readBack.tag.pictures[0].data, pictureData));
            readBack.dispose();
        } finally {
            Utilities.deleteBestEffort(tmpFilePath);
        }
    }
}
