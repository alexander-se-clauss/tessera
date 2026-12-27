package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.List;

@Converter
public class PlacedNpcListJsonConverter implements AttributeConverter<List<PlacedNpcData>, String> {

    @Override
    public String convertToDatabaseColumn(List<PlacedNpcData> attribute) {
        return JsonSupport.writeValue(attribute == null ? List.of() : attribute);
    }

    @Override
    public List<PlacedNpcData> convertToEntityAttribute(String dbData) {
        return dbData == null ? List.of() : JsonSupport.readValue(dbData, JsonSupport.PLACED_NPC_LIST);
    }
}
