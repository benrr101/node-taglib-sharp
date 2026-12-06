import {assert} from "chai";
import {suite, test} from "@testdeck/mocha";

import * as fs from "fs";
import ExtendedFileTests from "./utilities/extendedFileTests";
import TestConstants from "./utilities/testConstants";
import Utilities from "./utilities/utilities";
import {ByteVector, File, Picture, TagTypes, XiphComment} from "../src";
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
    public writeCommentPacketSizeMultipleOf255() {
        // Arrange - the Opus comment packet is "OpusTags" followed by the rendered comment
        const tmpFilePath = TestConstants.getTempFilePath(Ogg_Opus_FileTests.tmpFileName);
        fs.copyFileSync(Ogg_Opus_FileTests.sampleFilePath, tmpFilePath);

        try {
            const file = File.createFromPath(tmpFilePath);
            const comment = <XiphComment> file.getTag(TagTypes.Xiph, false);
            file.tag.pictures = [Picture.fromData(ByteVector.fromSize(70000, 0x55))];
            file.tag.title = "x";
            const packetSize = 8 + comment.render(true).length;
            const title = "x".repeat(1 + 255 - (packetSize % 255));
            file.tag.title = title;
            assert.strictEqual((8 + comment.render(true).length) % 255, 0);

            // Act
            file.save();
            file.dispose();

            // Assert
            const readBack = File.createFromPath(tmpFilePath);
            assert.strictEqual(readBack.tag.title, title);
            assert.strictEqual(readBack.tag.pictures.length, 1);
            readBack.dispose();
        } finally {
            Utilities.deleteBestEffort(tmpFilePath);
        }
    }
}
